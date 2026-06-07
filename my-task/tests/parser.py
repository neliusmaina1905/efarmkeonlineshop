#!/usr/bin/env python3
"""Parse a Jest --json report into a normalized {test_name: STATUS} mapping.

Reads the Jest JSON report from a file path (first CLI arg) or from stdin, and prints
a JSON object on stdout mapping each test to one of: PASSED, FAILED, SKIPPED.

Both the leaf test title (e.g. "reserve returns a reservation token to the holder")
and the full name (e.g. "Auction reservation ownership reserve returns ...") are
emitted as keys so the harness can match on either convention. The names here are the
ones referenced by fail_to_pass / pass_to_pass in config.json.
"""
import json
import sys

STATUS_MAP = {
    "passed": "PASSED",
    "failed": "FAILED",
    "pending": "SKIPPED",
    "skipped": "SKIPPED",
    "todo": "SKIPPED",
    "disabled": "SKIPPED",
}


def load_report(raw):
    raw = raw.strip()
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        # In case anything leaked before the JSON object, retry from the first brace.
        start = raw.find("{")
        if start == -1:
            return None
        try:
            return json.loads(raw[start:])
        except json.JSONDecodeError:
            return None


def main():
    if len(sys.argv) > 1:
        with open(sys.argv[1], "r", encoding="utf-8") as fh:
            raw = fh.read()
    else:
        raw = sys.stdin.read()

    report = load_report(raw)
    results = {}

    if report:
        for suite in report.get("testResults", []):
            for case in suite.get("assertionResults", []):
                status = STATUS_MAP.get(case.get("status", ""), "FAILED")
                title = case.get("title")
                full = case.get("fullName")
                if title:
                    results[title] = status
                if full and full != title:
                    results[full] = status

    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
