#!/usr/bin/env bash
set -euo pipefail

DEST="${TRAFFICFORENSICS_BIN:-/usr/local/bin/trafficforensics}"
DEST_DIR="$(dirname "${DEST}")"

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "${TMP_SCRIPT}"' EXIT

cat > "${TMP_SCRIPT}" <<'PYEOF'
#!/usr/bin/env python3
"""trafficforensics - forensic JSON statistics for nginx access logs.

Reads a directory tree of `.log` and `.log.gz` files and emits a
single-line JSON forensic report.  Two per-line formats are supported
and auto-detected: the standard nginx "combined" log format and a JSON
event format (one object per line with ts/ip/method/path/status/bytes/
referer/ua and an optional request_time field).
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from math import ceil
from typing import Iterable, Optional
from urllib.parse import urlparse

_COMBINED_RE = re.compile(
    r'^(?P<ip>\S+)'
    r'\s+\S+'
    r'\s+\S+'
    r'\s+\['
    r'(?P<ts>\d{2}/[A-Za-z]{3}/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4})'
    r'\]'
    r'\s+"(?P<method>[A-Z]+)\s+(?P<path>\S+)\s+HTTP/[^"]+"'
    r'\s+(?P<status>\d{3})'
    r'\s+(?P<bytes>\d+|-)'
    r'\s+"(?P<referer>[^"]*)"'
    r'\s+"(?P<ua>[^"]*)"'
    r'\s*$'
)

_UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
_HEX_RE = re.compile(r'^[0-9a-f]{16,}$')
_NUM_RE = re.compile(r'^[0-9]+$')
_BOT_RE = re.compile(
    r'bot|crawl|spider|slurp|curl|wget|python-requests|httpie|scrapy',
    re.IGNORECASE,
)

_MONTHS = {m: i + 1 for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
)}


def _parse_combined_ts(s: str) -> datetime:
    date_part, tz_part = s.rsplit(" ", 1)
    day, mon, rest = date_part.split("/", 2)
    parts = rest.split(":")
    year, hh, mm, ss = int(parts[0]), int(parts[1]), int(parts[2]), int(parts[3])
    sign = 1 if tz_part[0] == "+" else -1
    tz_h = int(tz_part[1:3])
    tz_m = int(tz_part[3:5])
    offset = timezone(sign * timedelta(hours=tz_h, minutes=tz_m))
    return datetime(year, _MONTHS[mon], int(day), hh, mm, ss, tzinfo=offset).astimezone(timezone.utc)


def _parse_iso_ts(s: str) -> datetime:
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    return datetime.fromisoformat(s).astimezone(timezone.utc)


def _normalize_path(path: str) -> str:
    if "?" in path:
        path = path.split("?", 1)[0]
    if not path:
        return path
    out = []
    for seg in path.split("/"):
        if seg == "":
            out.append(seg)
        elif _UUID_RE.match(seg):
            out.append(":uuid")
        elif _HEX_RE.match(seg):
            out.append(":hex")
        elif _NUM_RE.match(seg):
            out.append(":id")
        else:
            out.append(seg)
    return "/".join(out)


def _percentile_nearest_rank(xs: list, p: float) -> Optional[float]:
    n = len(xs)
    if n == 0:
        return None
    idx = ceil(p / 100.0 * n) - 1
    if idx < 0:
        idx = 0
    if idx >= n:
        idx = n - 1
    return xs[idx]


def _open_log(path: str):
    if path.endswith(".gz"):
        return gzip.open(path, "rt", encoding="utf-8", errors="replace")
    return open(path, "r", encoding="utf-8", errors="replace")


def _find_log_files(root: str) -> list[str]:
    files: list[str] = []
    for dirpath, _, filenames in os.walk(root):
        for fn in filenames:
            if fn.endswith(".log") or fn.endswith(".log.gz"):
                files.append(os.path.join(dirpath, fn))
    return sorted(files)


def _parse_line(line: str):
    s = line.strip()
    if not s:
        return None
    if s.startswith("{"):
        try:
            obj = json.loads(s)
            ts = _parse_iso_ts(obj["ts"])
        except Exception:
            return "malformed"
        try:
            b_raw = obj.get("bytes", 0)
            b = 0 if str(b_raw) == "-" else int(b_raw)
            rec = {
                "ip": str(obj["ip"]),
                "method": str(obj["method"]),
                "path": str(obj["path"]),
                "status": int(obj["status"]),
                "bytes": b,
                "referer": str(obj.get("referer", "-")),
                "ua": str(obj.get("ua", "")),
                "ts": ts,
                "request_time": (
                    float(obj["request_time"]) if "request_time" in obj else None
                ),
            }
            return rec
        except Exception:
            return "malformed"
    m = _COMBINED_RE.match(s)
    if not m:
        return "malformed"
    try:
        ts = _parse_combined_ts(m.group("ts"))
    except Exception:
        return "malformed"
    b_raw = m.group("bytes")
    return {
        "ip": m.group("ip"),
        "method": m.group("method"),
        "path": m.group("path"),
        "status": int(m.group("status")),
        "bytes": 0 if b_raw == "-" else int(b_raw),
        "referer": m.group("referer"),
        "ua": m.group("ua"),
        "ts": ts,
        "request_time": None,
    }


def _topk(c: Counter, k: int) -> list:
    return [[name, cnt] for name, cnt in sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[:k]]


def analyze(log_dir: str, top_k: int, burst_threshold: int, session_gap_minutes: int) -> dict:
    files = _find_log_files(log_dir)

    total = 0
    malformed = 0
    statuses: Counter = Counter()
    methods: Counter = Counter()
    paths: Counter = Counter()
    uas: Counter = Counter()
    referer_hosts: Counter = Counter()
    minute_counts: Counter = Counter()
    minute_5xx: Counter = Counter()
    bot_count = 0
    human_count = 0
    ip_times: dict[str, list[datetime]] = defaultdict(list)
    request_times: list[float] = []
    ips: set[str] = set()

    for fp in files:
        with _open_log(fp) as fh:
            for raw in fh:
                rec = _parse_line(raw)
                if rec is None:
                    continue
                if rec == "malformed":
                    malformed += 1
                    continue
                total += 1
                ips.add(rec["ip"])
                statuses[f"{rec['status'] // 100}xx"] += 1
                methods[rec["method"]] += 1
                paths[_normalize_path(rec["path"])] += 1
                ua = rec["ua"]
                if ua:
                    uas[ua] += 1
                ref = rec["referer"]
                if ref and ref != "-":
                    host = urlparse(ref).hostname
                    if host:
                        referer_hosts[host] += 1
                minute = rec["ts"].astimezone(timezone.utc).replace(second=0, microsecond=0)
                minute_key = minute.strftime("%Y-%m-%dT%H:%M:00Z")
                minute_counts[minute_key] += 1
                if 500 <= rec["status"] < 600:
                    minute_5xx[minute_key] += 1
                if _BOT_RE.search(ua or ""):
                    bot_count += 1
                else:
                    human_count += 1
                ip_times[rec["ip"]].append(rec["ts"])
                if rec["request_time"] is not None:
                    request_times.append(rec["request_time"])

    sessions_total = 0
    session_sizes: list[int] = []
    gap = timedelta(minutes=session_gap_minutes)
    for ip, times in ip_times.items():
        times.sort()
        cur = 1
        for i in range(1, len(times)):
            if times[i] - times[i - 1] > gap:
                session_sizes.append(cur)
                sessions_total += 1
                cur = 1
            else:
                cur += 1
        session_sizes.append(cur)
        sessions_total += 1

    if session_sizes:
        sorted_s = sorted(session_sizes)
        rps = {
            "mean": round(sum(session_sizes) / len(session_sizes), 4),
            "p50": _percentile_nearest_rank(sorted_s, 50),
            "p95": _percentile_nearest_rank(sorted_s, 95),
        }
    else:
        rps = {"mean": 0.0, "p50": 0, "p95": 0}

    burst = sorted([m for m, c in minute_5xx.items() if c >= burst_threshold])

    if request_times:
        sorted_rt = sorted(request_times)
        rt = {
            "p50": round(_percentile_nearest_rank(sorted_rt, 50), 4),
            "p95": round(_percentile_nearest_rank(sorted_rt, 95), 4),
            "p99": round(_percentile_nearest_rank(sorted_rt, 99), 4),
        }
    else:
        rt = {"p50": None, "p95": None, "p99": None}

    return {
        "total_requests": total,
        "malformed_lines": malformed,
        "files_read": len(files),
        "unique_ips": len(ips),
        "bot_requests": bot_count,
        "human_requests": human_count,
        "status_classes": dict(statuses),
        "methods": dict(methods),
        "top_paths": _topk(paths, top_k),
        "top_user_agents": _topk(uas, top_k),
        "top_referrer_hosts": _topk(referer_hosts, top_k),
        "traffic_by_minute": dict(minute_counts),
        "burst_minutes": burst,
        "sessions": {
            "total": sessions_total,
            "requests_per_session": rps,
        },
        "response_time_seconds": rt,
    }


def main(argv: Optional[list[str]] = None) -> int:
    p = argparse.ArgumentParser(
        prog="trafficforensics",
        description="Forensic JSON statistics for a directory of nginx access logs.",
    )
    p.add_argument("log_dir", help="directory containing .log and .log.gz files (recursive)")
    p.add_argument("--top", type=int, default=5, help="K used for top_* lists (default: 5)")
    p.add_argument(
        "--burst-threshold",
        type=int,
        default=5,
        help="minimum 5xx responses in a single minute to flag a burst (default: 5)",
    )
    p.add_argument(
        "--session-gap-minutes",
        type=int,
        default=30,
        help="gap (minutes, strict) that splits per-IP requests into sessions (default: 30)",
    )
    args = p.parse_args(argv)

    if args.top < 0 or args.burst_threshold < 1 or args.session_gap_minutes < 0:
        p.error("flag values must be non-negative (and burst-threshold >= 1)")

    report = analyze(
        args.log_dir,
        top_k=args.top,
        burst_threshold=args.burst_threshold,
        session_gap_minutes=args.session_gap_minutes,
    )
    print(json.dumps(report, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
PYEOF

install_script() {
    local src="$1" dest="$2"
    if [ -w "$(dirname "${dest}")" ]; then
        install -m 0755 "${src}" "${dest}"
    else
        sudo install -m 0755 "${src}" "${dest}"
    fi
}

install_script "${TMP_SCRIPT}" "${DEST}"

"${DEST}" --help >/dev/null

echo "trafficforensics installed at ${DEST}"
