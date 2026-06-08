#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path


def parse_results(text: str):
    results = []
    pattern = re.compile(r"^(PASS|FAIL)\s+(.+)$", re.MULTILINE)

    for match in pattern.finditer(text):
        raw_status, name = match.groups()
        results.append({
            "name": name.strip(),
            "status": "passed" if raw_status == "PASS" else "failed"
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
