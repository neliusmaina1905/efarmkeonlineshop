#!/usr/bin/env python3
"""Parse the behavioral harness output into a {"tests": [...]} document.

The harness prints one line per test in the form:

    PASS <test name>
    FAIL <test name>

We collect those into structured records. ANSI escapes (if any) are stripped so
colorized output does not break matching.
"""
import json
import re
import sys
from pathlib import Path

ANSI = re.compile(r"\x1b\[[0-9;]*m")
LINE = re.compile(r"^(PASS|FAIL)\s+(.+?)\s*$", re.MULTILINE)


def parse_results(text: str):
    text = ANSI.sub("", text)
    results = []
    seen = set()
    for match in LINE.finditer(text):
        raw_status, name = match.groups()
        name = name.strip()
        if name in seen:
            continue
        seen.add(name)
        results.append({
            "name": name,
            "status": "passed" if raw_status == "PASS" else "failed",
        })
    return results


def main():
    if len(sys.argv) >= 4:
        stdout_path = Path(sys.argv[1])
        stderr_path = Path(sys.argv[2])
        output_path = Path(sys.argv[3])

        content = ""
        if stdout_path.exists():
            content += stdout_path.read_text(errors="replace") + "\n"
        if stderr_path.exists():
            content += stderr_path.read_text(errors="replace") + "\n"

        output_path.write_text(json.dumps({"tests": parse_results(content)}, indent=2))
        return

    content = sys.stdin.read()
    print(json.dumps({"tests": parse_results(content)}, indent=2))


if __name__ == "__main__":
    main()
