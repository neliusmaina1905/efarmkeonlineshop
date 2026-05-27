#!/usr/bin/env bash
set -euo pipefail

DEST="${PLUTOVM_BIN:-/usr/local/bin/plutovm}"
TMP_SCRIPT="$(mktemp)"
trap 'rm -f "${TMP_SCRIPT}"' EXIT

cat > "${TMP_SCRIPT}" <<'PYEOF'
#!/usr/bin/env python3
"""plutovm - PlutoVM v1 stack-based virtual machine.

Implements the PlutoVM v1 semantics described in the task instruction.
Values are 32-bit signed integers normalised on every operation;
DIV/MOD truncate toward zero (sign of dividend for MOD); shifts mask
the count to its low 5 bits; SHR is arithmetic and USHR is logical.
"""

from __future__ import annotations

import argparse
import re
import sys
from typing import Optional

INT32_MIN = -(1 << 31)
INT32_MAX = (1 << 31) - 1
MASK32 = 0xFFFFFFFF
CALL_DEPTH_MAX = 1000
MAX_LOCALS = 256

LABEL_RE = re.compile(r"^[a-z_][a-z0-9_]*$")


def s32(n: int) -> int:
    n &= MASK32
    if n >= (1 << 31):
        n -= (1 << 32)
    return n


def u32(n: int) -> int:
    return n & MASK32


def trunc_div(a: int, b: int) -> int:
    q = abs(a) // abs(b)
    if (a < 0) ^ (b < 0):
        q = -q
    return s32(q)


def trunc_mod(a: int, b: int) -> int:
    r = abs(a) % abs(b)
    if a < 0:
        r = -r
    return s32(r)


class VMError(Exception):
    def __init__(self, msg: str, line: int) -> None:
        super().__init__(msg)
        self.msg = msg
        self.line = line


class ParseError(Exception):
    def __init__(self, msg: str, line: int) -> None:
        super().__init__(msg)
        self.msg = msg
        self.line = line


def _parse_operand_int(s: str) -> int:
    if not re.match(r"^-?\d+$", s):
        raise ValueError("not an integer")
    return s32(int(s))


def parse(source: str) -> tuple[list[tuple[str, object, int]], dict[str, int]]:
    instrs: list[tuple[str, object, int]] = []
    labels: dict[str, int] = {}
    raw_lines = source.split("\n")
    for idx, raw in enumerate(raw_lines):
        line_no = idx + 1
        if ";" in raw:
            raw = raw[: raw.index(";")]
        s = raw.strip()
        if not s:
            continue
        if s.endswith(":"):
            name = s[:-1].strip()
            if not LABEL_RE.match(name):
                raise ParseError(f"invalid operand", line_no)
            if name in labels:
                raise ParseError(f"duplicate label: {name}", line_no)
            labels[name] = len(instrs)
            continue
        parts = s.split(None, 1)
        opcode = parts[0]
        operand_text = parts[1].strip() if len(parts) > 1 else None
        instrs.append((opcode, operand_text, line_no))
    return instrs, labels


class Frame:
    __slots__ = ("return_pc", "locals")

    def __init__(self, return_pc: int) -> None:
        self.return_pc = return_pc
        self.locals: list[int] = []


def _ensure_local(frame: Frame, idx: int, line: int) -> None:
    if idx < 0 or idx >= MAX_LOCALS:
        raise VMError("invalid local index", line)
    while len(frame.locals) <= idx:
        frame.locals.append(0)


_BINARY_INT_OPS = {"ADD", "SUB", "MUL", "DIV", "MOD",
                   "AND", "OR", "XOR",
                   "SHL", "SHR", "USHR"}
_BINARY_CMP_OPS = {"EQ", "NE", "LT", "GT", "LE", "GE", "LT_U", "GT_U"}
_KNOWN_OPCODES = {
    "PUSH", "POP", "DUP", "SWAP", "OVER", "ROT",
    "ADD", "SUB", "MUL", "DIV", "MOD", "NEG",
    "AND", "OR", "XOR", "NOT_BIT",
    "SHL", "SHR", "USHR",
    "EQ", "NE", "LT", "GT", "LE", "GE", "LT_U", "GT_U",
    "NOT",
    "JMP", "JZ", "JNZ", "CALL", "RET",
    "ARGS", "LOAD", "STORE",
    "PRINT", "PRINTU", "PRINTC", "PRINTH", "READ",
    "HALT",
}


def execute(
    instrs: list[tuple[str, object, int]],
    labels: dict[str, int],
    initial_args: list[int],
    stdin,
    stdout,
    stderr,
) -> int:
    op_stack: list[int] = [s32(v) for v in initial_args]
    main_frame = Frame(return_pc=-1)
    call_stack: list[Frame] = [main_frame]

    pc = 0
    n = len(instrs)

    def pop() -> int:
        if not op_stack:
            raise VMError("stack underflow", instrs[pc][2])
        return op_stack.pop()

    while pc < n:
        opcode, operand, line_no = instrs[pc]
        if opcode not in _KNOWN_OPCODES:
            raise VMError(f"unknown opcode: {opcode}", line_no)
        cur_frame = call_stack[-1]

        if opcode == "PUSH":
            if operand is None:
                raise VMError("invalid operand", line_no)
            try:
                v = _parse_operand_int(operand)
            except ValueError:
                raise VMError("invalid operand", line_no)
            op_stack.append(v)
        elif opcode == "POP":
            pop()
        elif opcode == "DUP":
            if not op_stack:
                raise VMError("stack underflow", line_no)
            op_stack.append(op_stack[-1])
        elif opcode == "SWAP":
            if len(op_stack) < 2:
                raise VMError("stack underflow", line_no)
            op_stack[-1], op_stack[-2] = op_stack[-2], op_stack[-1]
        elif opcode == "OVER":
            if len(op_stack) < 2:
                raise VMError("stack underflow", line_no)
            op_stack.append(op_stack[-2])
        elif opcode == "ROT":
            if len(op_stack) < 3:
                raise VMError("stack underflow", line_no)
            a = op_stack[-3]
            op_stack[-3] = op_stack[-2]
            op_stack[-2] = op_stack[-1]
            op_stack[-1] = a
        elif opcode in _BINARY_INT_OPS:
            b = pop()
            a = pop()
            if opcode == "ADD":
                op_stack.append(s32(a + b))
            elif opcode == "SUB":
                op_stack.append(s32(a - b))
            elif opcode == "MUL":
                op_stack.append(s32(a * b))
            elif opcode == "DIV":
                if b == 0:
                    raise VMError("divide by zero", line_no)
                op_stack.append(trunc_div(a, b))
            elif opcode == "MOD":
                if b == 0:
                    raise VMError("divide by zero", line_no)
                op_stack.append(trunc_mod(a, b))
            elif opcode == "AND":
                op_stack.append(s32(u32(a) & u32(b)))
            elif opcode == "OR":
                op_stack.append(s32(u32(a) | u32(b)))
            elif opcode == "XOR":
                op_stack.append(s32(u32(a) ^ u32(b)))
            elif opcode == "SHL":
                op_stack.append(s32(u32(a) << (u32(b) & 0x1F)))
            elif opcode == "SHR":
                count = u32(b) & 0x1F
                op_stack.append(s32(a >> count))
            elif opcode == "USHR":
                count = u32(b) & 0x1F
                op_stack.append(s32(u32(a) >> count))
        elif opcode == "NEG":
            v = pop()
            op_stack.append(s32(-v))
        elif opcode == "NOT_BIT":
            v = pop()
            op_stack.append(s32(u32(~v)))
        elif opcode == "NOT":
            v = pop()
            op_stack.append(1 if v == 0 else 0)
        elif opcode in _BINARY_CMP_OPS:
            b = pop()
            a = pop()
            if opcode == "EQ":
                r = a == b
            elif opcode == "NE":
                r = a != b
            elif opcode == "LT":
                r = a < b
            elif opcode == "GT":
                r = a > b
            elif opcode == "LE":
                r = a <= b
            elif opcode == "GE":
                r = a >= b
            elif opcode == "LT_U":
                r = u32(a) < u32(b)
            else:
                r = u32(a) > u32(b)
            op_stack.append(1 if r else 0)
        elif opcode == "JMP":
            if operand is None or operand not in labels:
                raise VMError(f"unknown label: {operand}", line_no)
            pc = labels[operand]
            continue
        elif opcode == "JZ":
            if operand is None or operand not in labels:
                raise VMError(f"unknown label: {operand}", line_no)
            v = pop()
            if v == 0:
                pc = labels[operand]
                continue
        elif opcode == "JNZ":
            if operand is None or operand not in labels:
                raise VMError(f"unknown label: {operand}", line_no)
            v = pop()
            if v != 0:
                pc = labels[operand]
                continue
        elif opcode == "CALL":
            if operand is None or operand not in labels:
                raise VMError(f"unknown label: {operand}", line_no)
            target = labels[operand]
            arg_count = 0
            if target < n and instrs[target][0] == "ARGS":
                ao = instrs[target][1]
                try:
                    arg_count = int(ao) if ao is not None else 0
                except (TypeError, ValueError):
                    raise VMError("invalid operand", instrs[target][2])
                if arg_count < 0:
                    raise VMError("invalid operand", instrs[target][2])
            if len(op_stack) < arg_count:
                raise VMError("stack underflow", line_no)
            if arg_count > MAX_LOCALS:
                raise VMError("invalid local index", instrs[target][2])
            popped = []
            for _ in range(arg_count):
                popped.append(op_stack.pop())
            popped.reverse()
            new_frame = Frame(return_pc=pc + 1)
            new_frame.locals = popped + [0] * (max(0, 0))
            if len(call_stack) >= CALL_DEPTH_MAX:
                raise VMError("call stack overflow", line_no)
            call_stack.append(new_frame)
            pc = target
            continue
        elif opcode == "RET":
            if len(call_stack) <= 1:
                raise VMError("stack underflow", line_no)
            ret_val = pop()
            frame = call_stack.pop()
            op_stack.append(ret_val)
            pc = frame.return_pc
            continue
        elif opcode == "ARGS":
            if operand is None:
                raise VMError("invalid operand", line_no)
            try:
                count = int(operand)
            except ValueError:
                raise VMError("invalid operand", line_no)
            if count < 0 or count > MAX_LOCALS:
                raise VMError("invalid local index", line_no)
            while len(cur_frame.locals) < count:
                cur_frame.locals.append(0)
        elif opcode == "LOAD":
            if operand is None:
                raise VMError("invalid operand", line_no)
            try:
                idx = int(operand)
            except ValueError:
                raise VMError("invalid operand", line_no)
            _ensure_local(cur_frame, idx, line_no)
            op_stack.append(cur_frame.locals[idx])
        elif opcode == "STORE":
            if operand is None:
                raise VMError("invalid operand", line_no)
            try:
                idx = int(operand)
            except ValueError:
                raise VMError("invalid operand", line_no)
            v = pop()
            _ensure_local(cur_frame, idx, line_no)
            cur_frame.locals[idx] = v
        elif opcode == "PRINT":
            v = pop()
            stdout.write(f"{v}\n")
        elif opcode == "PRINTU":
            v = pop()
            stdout.write(f"{u32(v)}\n")
        elif opcode == "PRINTC":
            v = pop()
            stdout.write(chr(v & 0xFF))
        elif opcode == "PRINTH":
            v = pop()
            stdout.write(f"{u32(v):08x}\n")
        elif opcode == "READ":
            line = stdin.readline()
            if line == "":
                raise VMError("read failed", line_no)
            line = line.strip()
            try:
                v = _parse_operand_int(line)
            except ValueError:
                raise VMError("read failed", line_no)
            op_stack.append(v)
        elif opcode == "HALT":
            v = pop()
            return v & 0xFF
        pc += 1

    return 0


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="plutovm",
        description="PlutoVM v1 stack-based virtual machine interpreter.",
    )
    parser.add_argument("program", help="path to a .pvm source file")
    parser.add_argument(
        "--arg",
        action="append",
        default=[],
        help="push integer argument onto stack at start (repeatable, left-to-right)",
    )
    args = parser.parse_args(argv)

    try:
        with open(args.program, "r", encoding="utf-8") as fh:
            source = fh.read()
    except OSError as e:
        sys.stderr.write(f"ERROR: cannot read program: {e}\n")
        return 1

    try:
        initial: list[int] = []
        for a in args.arg:
            try:
                initial.append(int(a))
            except ValueError:
                sys.stderr.write(f"ERROR: invalid --arg: {a}\n")
                return 1
        instrs, labels = parse(source)
        return execute(instrs, labels, initial, sys.stdin, sys.stdout, sys.stderr)
    except ParseError as e:
        sys.stderr.write(f"ERROR: {e.msg} at line {e.line}\n")
        return 1
    except VMError as e:
        sys.stderr.write(f"ERROR: {e.msg} at line {e.line}\n")
        return 1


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
echo "plutovm installed at ${DEST}"
