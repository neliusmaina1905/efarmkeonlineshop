#!/usr/bin/env python3
"""Generate a deterministic Combined-Log-Format access.log fixture and print
the ground-truth values needed by the test suite. Run once locally; the
resulting access.log is committed and shipped inside the task image.

This file is NOT shipped to the agent. It lives in the repo so reviewers can
re-derive truth and so the log file remains reproducible.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import random
from collections import Counter, defaultdict
from pathlib import Path

random.seed(20240615)

OUT_DIR = Path(__file__).parent
LOG_PATH = OUT_DIR / "data" / "access.log"
TRUTH_PATH = OUT_DIR / "expected_report.json"

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36"
REFERER = "-"

# ----- Spec -------------------------------------------------------------------
# Date used for every entry: 2024-06-15. Hours are deliberately distributed
# so that hour 14 has the most traffic by a clear margin.

BASE_DAY = dt.datetime(2024, 6, 15, 0, 0, 0, tzinfo=dt.timezone.utc)

# Normal "user" IPs and how many 200 OK requests each makes, plus hour bias.
# (ip, total_200_requests)
USERS = [
    ("10.0.0.1", 50),
    ("10.0.0.2", 35),
    ("10.0.0.3", 28),
    ("10.0.0.4", 20),
    ("10.0.0.5", 15),
    ("10.0.0.6", 10),
    ("10.0.0.7", 8),
]

USER_PATHS = [
    "/index.html",
    "/about",
    "/contact",
    "/products",
    "/products/widget",
    "/products/sprocket",
    "/cart",
    "/static/style.css",
    "/static/app.js",
    "/static/logo.png",
]

USER_BYTES = {
    "/index.html": 2048,
    "/about": 1024,
    "/contact": 512,
    "/products": 4096,
    "/products/widget": 1536,
    "/products/sprocket": 1536,
    "/cart": 768,
    "/static/style.css": 8192,
    "/static/app.js": 16384,
    "/static/logo.png": 32768,
}


def fmt_time(ts: dt.datetime) -> str:
    return ts.strftime("[%d/%b/%Y:%H:%M:%S +0000]")


def line(ip: str, ts: dt.datetime, method: str, path: str, status: int, nbytes):
    bytes_field = "-" if nbytes is None else str(nbytes)
    return (
        f'{ip} - - {fmt_time(ts)} "{method} {path} HTTP/1.1" '
        f'{status} {bytes_field} "{REFERER}" "{UA}"'
    )


entries: list[tuple[dt.datetime, str]] = []


def add(ip, hour, minute, second, method, path, status, nbytes):
    ts = BASE_DAY.replace(hour=hour, minute=minute, second=second)
    entries.append((ts, line(ip, ts, method, path, status, nbytes)))


# ----- Generate normal user traffic ------------------------------------------
# Distribute each user's requests across the day, with hour 14 being the peak.
# To keep the peak deterministic, we hand-allocate counts per hour.

# We want hour 14 to be the unique peak. Pick a peak-hour count = 40 (across
# all IPs combined) and other hours much lower.

# Strategy: for each user, allocate roughly half their hits to hour 14 and
# spread the rest across other hours.

for ip, total in USERS:
    peak_share = total // 2
    rest = total - peak_share

    # Peak hour 14
    for i in range(peak_share):
        minute = (i * 7 + hash(ip) % 13) % 60
        second = (i * 11) % 60
        path = USER_PATHS[i % len(USER_PATHS)]
        add(ip, 14, minute, second, "GET", path, 200, USER_BYTES[path])

    # Spread remaining requests across other hours
    other_hours = [8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20]
    for i in range(rest):
        hour = other_hours[i % len(other_hours)]
        minute = (i * 5 + hash(ip + str(hour)) % 17) % 60
        second = (i * 13) % 60
        path = USER_PATHS[(i + 3) % len(USER_PATHS)]
        add(ip, hour, minute, second, "GET", path, 200, USER_BYTES[path])

# ----- Scanner IPs ------------------------------------------------------------
# 198.51.100.7 -> 25 distinct 404 paths (scanner, above threshold of 15)
# 198.51.100.8 -> 18 distinct 404 paths (scanner)
# 198.51.100.9 -> 10 distinct 404 paths (NOT scanner)

SCAN_PREFIXES = [
    "/admin", "/wp-admin", "/wp-login.php", "/.env", "/config.php",
    "/phpinfo.php", "/server-status", "/.git/config", "/backup.zip",
    "/old/", "/test/", "/setup.php", "/install.php", "/.svn/",
    "/.DS_Store", "/.htaccess", "/db.sql", "/credentials.txt",
    "/api/v1/admin", "/api/v2/admin", "/console", "/manage",
    "/cgi-bin/test", "/etc/passwd", "/private/", "/secret",
    "/owa/", "/exchange/", "/jenkins", "/jmx-console",
]


def scanner_lines(ip: str, distinct: int, start_hour: int):
    """Generate `distinct` lines, all 404, all distinct paths."""
    for i in range(distinct):
        minute = (i * 2) % 60
        second = (i * 17) % 60
        path = SCAN_PREFIXES[i % len(SCAN_PREFIXES)]
        if i >= len(SCAN_PREFIXES):
            path = path + f"?v={i}"  # keeps it distinct but realistic
        add(ip, start_hour, minute, second, "GET", path, 404, 162)


scanner_lines("198.51.100.7", 25, 3)
scanner_lines("198.51.100.8", 18, 4)
scanner_lines("198.51.100.9", 10, 5)

# ----- 5xx error paths --------------------------------------------------------
# Top 3 error paths must be deterministic:
#   /api/checkout -> 12 errors (status 500)
#   /api/login    -> 9 errors  (status 502)
#   /api/search   -> 6 errors  (status 503)
# And a fourth lower one to ensure we pick the top 3 correctly.
#   /api/cart     -> 3 errors  (status 500)

ERROR_SPEC = [
    ("/api/checkout", 500, 12, "203.0.113.5"),
    ("/api/login", 502, 9, "203.0.113.6"),
    ("/api/search", 503, 6, "203.0.113.7"),
    ("/api/cart", 500, 3, "203.0.113.8"),
]

for path, status, count, ip in ERROR_SPEC:
    for i in range(count):
        # spread across hours but avoid making any single hour beat 14
        hour = 6 + (i % 3)  # 6, 7, 8
        minute = (i * 5) % 60
        second = (i * 23) % 60
        add(ip, hour, minute, second, "POST", path, status, 256)

# ----- Some assorted non-5xx errors (3xx, 401) so report.json is realistic ----
add("10.0.0.1", 9, 30, 0, "GET", "/login", 401, 0)
add("10.0.0.2", 9, 31, 0, "GET", "/login", 401, 0)
add("10.0.0.3", 9, 32, 0, "GET", "/old-page", 301, 0)
add("10.0.0.4", 9, 33, 0, "GET", "/old-page", 301, 0)

# ----- A bytes "-" entry to exercise the bytes parser -------------------------
add("10.0.0.1", 10, 5, 0, "HEAD", "/health", 200, None)
add("10.0.0.2", 10, 5, 30, "HEAD", "/health", 200, None)

# ----- Sort by timestamp and write --------------------------------------------
entries.sort(key=lambda e: e[0])
LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
with LOG_PATH.open("w", encoding="ascii") as f:
    for _, ln in entries:
        f.write(ln + "\n")

# ----- Compute truth ----------------------------------------------------------
ip_counts: Counter[str] = Counter()
ip_404_paths: defaultdict[str, set[str]] = defaultdict(set)
err_path_counts: Counter[str] = Counter()
total_bytes = 0
hour_counts: Counter[str] = Counter()

import re
LOG_RE = re.compile(
    r'^(?P<ip>\S+) \S+ \S+ \[(?P<ts>[^\]]+)\] '
    r'"(?P<method>\S+) (?P<path>\S+) [^"]+" '
    r'(?P<status>\d{3}) (?P<bytes>\S+) "[^"]*" "[^"]*"$'
)

with LOG_PATH.open() as f:
    for raw in f:
        m = LOG_RE.match(raw.rstrip("\n"))
        assert m, f"failed to parse: {raw!r}"
        ip = m["ip"]
        status = int(m["status"])
        path = m["path"]
        bytes_field = m["bytes"]
        ts = dt.datetime.strptime(m["ts"], "%d/%b/%Y:%H:%M:%S %z")

        ip_counts[ip] += 1
        if status == 404:
            ip_404_paths[ip].add(path)
        if 500 <= status < 600:
            err_path_counts[path] += 1
        if bytes_field != "-":
            total_bytes += int(bytes_field)
        hour_counts[ts.strftime("%Y-%m-%dT%H")] += 1

top_ips = sorted(ip_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
scanner_ips = sorted(ip for ip, paths in ip_404_paths.items() if len(paths) >= 15)
error_paths = sorted(err_path_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:3]
peak_hour, _ = max(hour_counts.items(), key=lambda kv: (kv[1], -ord(kv[0][0])))
# Tie-break for peak_hour: highest count, then lexicographically earliest.
peak_hour = sorted(hour_counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]

truth = {
    "total_requests": sum(ip_counts.values()),
    "top_ips": [{"ip": ip, "count": c} for ip, c in top_ips],
    "scanner_ips": scanner_ips,
    "error_paths": [{"path": p, "count": c} for p, c in error_paths],
    "total_bytes": total_bytes,
    "peak_hour": peak_hour,
}

TRUTH_PATH.write_text(json.dumps(truth, indent=2) + "\n")
print(json.dumps(truth, indent=2))
print(f"\nWrote {LOG_PATH} ({len(entries)} lines)")
print(f"Wrote {TRUTH_PATH}")
