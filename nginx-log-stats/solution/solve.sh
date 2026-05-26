#!/usr/bin/env bash
set -euo pipefail

DEST="${LOGSTATS_BIN:-/usr/local/bin/logstats}"
DEST_DIR="$(dirname "$DEST")"

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "$TMP_SCRIPT"' EXIT

cat > "$TMP_SCRIPT" <<'PYEOF'
#!/usr/bin/env python3
"""logstats - compute JSON statistics from an nginx access log."""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter

_LOG_RE = re.compile(
    r'^(?P<ip>\S+)'
    r'\s+\S+'
    r'\s+\S+'
    r'\s+\[[^\]]+\]'
    r'\s+"(?P<method>[A-Z]+)\s+(?P<url>\S+)\s+HTTP/[^"]+"'
    r'\s+(?P<status>\d{3})'
    r'\s+(?P<bytes>\d+|-)'
)


def analyze(path: str, top_n: int) -> dict:
    total = 0
    malformed = 0
    ips: set[str] = set()
    status_classes: Counter[str] = Counter()
    methods: Counter[str] = Counter()
    urls: Counter[str] = Counter()
    total_bytes = 0

    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for raw in fh:
            line = raw.rstrip("\n").rstrip("\r")
            if not line.strip():
                continue
            m = _LOG_RE.match(line)
            if not m:
                malformed += 1
                continue
            total += 1
            ips.add(m.group("ip"))
            status = m.group("status")
            status_classes[status[0] + "xx"] += 1
            methods[m.group("method")] += 1
            urls[m.group("url")] += 1
            size = m.group("bytes")
            if size != "-":
                total_bytes += int(size)

    top_urls = sorted(urls.items(), key=lambda kv: (-kv[1], kv[0]))[:top_n]

    return {
        "total_requests": total,
        "unique_ips": len(ips),
        "status_classes": dict(status_classes),
        "methods": dict(methods),
        "top_urls": [[u, c] for u, c in top_urls],
        "total_bytes": total_bytes,
        "malformed_lines": malformed,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="logstats",
        description="Compute JSON statistics from an nginx access log.",
    )
    parser.add_argument("logfile", help="path to nginx access log file")
    parser.add_argument(
        "--top",
        type=int,
        default=5,
        help="number of entries to include in top_urls (default: 5)",
    )
    args = parser.parse_args(argv)

    if args.top < 0:
        parser.error("--top must be non-negative")

    report = analyze(args.logfile, args.top)
    print(json.dumps(report, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
PYEOF

install_script() {
    local src="$1" dest="$2"
    if [ -w "$(dirname "$dest")" ]; then
        install -m 0755 "$src" "$dest"
    else
        sudo install -m 0755 "$src" "$dest"
    fi
}

install_script "$TMP_SCRIPT" "$DEST"

"$DEST" --help >/dev/null

echo "logstats installed at $DEST"
