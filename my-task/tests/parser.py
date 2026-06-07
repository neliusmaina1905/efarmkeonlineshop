#!/usr/bin/env python3
"""Parse Jest --verbose output into {"tests": [{"name", "status"}]}.

Reads Jest stdout (argv[1]) and stderr (argv[2]) and writes the parsed result as
JSON to argv[3]. Test names are fully qualified as:

    <test-file>::<describe> > <nested describe> > <test title>

so they line up with fail_to_pass / pass_to_pass in config.json. The parser is
tolerant of ANSI color codes and Windows line endings, and reads from both streams
because Jest writes its result tree to stderr.
"""
import json
import re
import sys

# Strip ANSI color/style escape sequences so the symbol/indent regexes still match
# even if Jest emits colored output.
ANSI = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")

TEST_LINE = re.compile(r"^(\s+)(✓|✔|✕|✗|×|○|✎)\s+(.+?)(?:\s+\(\d+(?:\.\d+)?\s*m?s\))?\s*$")
DESC_LINE = re.compile(r"^(\s+)(\S[^\n]*?)\s*$")
FILE_LINE = re.compile(r"^(?:\x1b\[[0-9;]*m)*\s*(PASS|FAIL)\s+(\S+\.(?:ts|tsx|js|jsx|mjs|cjs))(?:\s|$)")

PASS_SYMS = {"✓", "✔"}
FAIL_SYMS = {"✕", "✗", "×"}
SKIP_SYMS = {"○", "✎"}

SKIP_DESC_PREFIXES = (
    "at ", "●", "•", "---", "===", "›",
    "Expected:", "Received:", "Difference:", "Error:",
    "Test Suites:", "Tests:", "Snapshots:", "Time:", "Ran all",
    "console.log", "console.error", "console.warn", "console.info",
    "PASS ", "FAIL ", "RUNS ",
)


def _clean(line: str) -> str:
    return ANSI.sub("", line.replace("\r", "")).rstrip()


def parse(stdout: str, stderr: str) -> dict:
    tests = []
    desc_stack = []
    indent_stack = []
    current_file = None

    text = (stdout or "") + "\n" + (stderr or "")
    for raw in text.split("\n"):
        line = _clean(raw)
        if not line:
            continue

        fm = FILE_LINE.match(line)
        if fm:
            current_file = fm.group(2).split("/")[-1]
            desc_stack = []
            indent_stack = []
            continue

        tm = TEST_LINE.match(line)
        if tm:
            indent = len(tm.group(1))
            sym = tm.group(2)
            name = tm.group(3).strip()
            while indent_stack and indent_stack[-1] >= indent:
                indent_stack.pop()
                desc_stack.pop()
            fq_name = " > ".join(desc_stack + [name]) if desc_stack else name
            if current_file:
                fq_name = f"{current_file}::{fq_name}"
            if sym in PASS_SYMS:
                status = "PASSED"
            elif sym in FAIL_SYMS:
                status = "FAILED"
            else:
                status = "SKIPPED"
            tests.append({"name": fq_name, "status": status})
            continue

        dm = DESC_LINE.match(line)
        if dm:
            indent = len(dm.group(1))
            label = dm.group(2).strip()
            if any(label.startswith(p) for p in SKIP_DESC_PREFIXES):
                continue
            while indent_stack and indent_stack[-1] >= indent:
                indent_stack.pop()
                desc_stack.pop()
            desc_stack.append(label)
            indent_stack.append(indent)
            continue

    return {"tests": tests}


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8", errors="replace") as f:
        stdout = f.read()
    with open(sys.argv[2], encoding="utf-8", errors="replace") as f:
        stderr = f.read()
    with open(sys.argv[3], "w", encoding="utf-8") as out:
        json.dump(parse(stdout, stderr), out, indent=2, ensure_ascii=False)
