#!/usr/bin/env python3
"""Parse the behavioral harness stdout into a list of {name, status} records.

The harness prints one line per test: "PASS <name>" or "FAIL <name>" (failures
are followed by an indented stack trace, which we ignore). Output is JSON on
stdout, e.g. [{"name": "...", "status": "passed"}, ...].
"""
import json
import re
import sys

LINE = re.compile(r"^(PASS|FAIL)\s+(.*\S)\s*$")


def main() -> int:
    data = sys.stdin.read()
    results = []
    seen = set()
    for line in data.splitlines():
        m = LINE.match(line)
        if not m:
            continue
        status = "passed" if m.group(1) == "PASS" else "failed"
        name = m.group(2)
        if name in seen:
            continue
        seen.add(name)
        results.append({"name": name, "status": status})
    json.dump(results, sys.stdout)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
