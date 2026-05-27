#!/usr/bin/env bash
set -euo pipefail

DEST="${PLUTOVM_BIN:-/usr/local/bin/plutovm}"
TMP_SCRIPT="$(mktemp)"
trap 'rm -f "${TMP_SCRIPT}"' EXIT

cat > "${TMP_SCRIPT}" <<'PYEOF'
#!/usr/bin/env python3
"""plutovm - PlutoVM v1 stack-based virtual machine.

Every stack slot holds one of three value classes: a 32-bit signed
integer, an opaque string handle, or an opaque heap handle.  String
and heap handles are represented internally with dedicated wrapper
objects so that any legitimate 32-bit integer value remains a valid
int and never accidentally aliases a handle.  Every typed opcode
runtime-checks its inputs and rejects the wrong value class with
``type mismatch`` (for int ops given a handle) or ``invalid handle``
(for handle ops given an int or a freed handle).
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

HEAP_MAX_CELLS = 1 << 20


class StringHandle:
    __slots__ = ("idx",)

    def __init__(self, idx: int) -> None:
        self.idx = idx

    def __eq__(self, other: object) -> bool:
        return isinstance(other, StringHandle) and self.idx == other.idx

    def __hash__(self) -> int:
        return hash(("s", self.idx))


class HeapHandle:
    __slots__ = ("idx",)

    def __init__(self, idx: int) -> None:
        self.idx = idx

    def __eq__(self, other: object) -> bool:
        return isinstance(other, HeapHandle) and self.idx == other.idx

    def __hash__(self) -> int:
        return hash(("h", self.idx))

LABEL_RE = re.compile(r"^[a-z_][a-z0-9_]*$")
INT_OPERAND_RE = re.compile(r"^-?\d+$")
STRING_OPERAND_RE = re.compile(r'^"((?:[^"\\]|\\.)*)"$')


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


class ThrowSignal(Exception):
    def __init__(self, value: int) -> None:
        self.value = value


def _is_str_handle(v: object) -> bool:
    return isinstance(v, StringHandle)


def _is_heap_handle(v: object) -> bool:
    return isinstance(v, HeapHandle)


def _is_int(v: object) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _check_int(v: object, line: int) -> int:
    if not _is_int(v):
        raise VMError("type mismatch", line)
    return v


def _parse_str_literal(text: str, line_no: int) -> bytes:
    m = STRING_OPERAND_RE.match(text)
    if not m:
        raise ParseError("invalid operand", line_no)
    body = m.group(1)
    out = bytearray()
    i = 0
    while i < len(body):
        c = body[i]
        if c == "\\":
            i += 1
            if i >= len(body):
                raise ParseError("invalid operand", line_no)
            esc = body[i]
            if esc == "n":
                out.append(0x0A)
            elif esc == "t":
                out.append(0x09)
            elif esc == "r":
                out.append(0x0D)
            elif esc == "0":
                out.append(0x00)
            elif esc == "\\":
                out.append(0x5C)
            elif esc == '"':
                out.append(0x22)
            elif esc == "x":
                if i + 2 >= len(body):
                    raise ParseError("invalid operand", line_no)
                hexd = body[i + 1: i + 3]
                if not re.match(r"^[0-9a-fA-F]{2}$", hexd):
                    raise ParseError("invalid operand", line_no)
                out.append(int(hexd, 16))
                i += 2
            else:
                raise ParseError("invalid operand", line_no)
            i += 1
        else:
            out += c.encode("utf-8")
            i += 1
    return bytes(out)


def parse(source: str) -> tuple[list[tuple[str, object, int]], dict[str, int]]:
    instrs: list[tuple[str, object, int]] = []
    labels: dict[str, int] = {}
    raw_lines = source.split("\n")
    for idx, raw in enumerate(raw_lines):
        line_no = idx + 1
        # Strip ; comments respecting string literals.
        cleaned_chars = []
        in_string = False
        escape_next = False
        for ch in raw:
            if escape_next:
                cleaned_chars.append(ch)
                escape_next = False
                continue
            if ch == "\\" and in_string:
                cleaned_chars.append(ch)
                escape_next = True
                continue
            if ch == '"':
                in_string = not in_string
                cleaned_chars.append(ch)
                continue
            if ch == ";" and not in_string:
                break
            cleaned_chars.append(ch)
        s = "".join(cleaned_chars).strip()
        if not s:
            continue
        if s.endswith(":") and not s.startswith('"'):
            name = s[:-1].strip()
            if not LABEL_RE.match(name):
                raise ParseError("invalid operand", line_no)
            if name in labels:
                raise ParseError(f"duplicate label: {name}", line_no)
            labels[name] = len(instrs)
            continue
        if " " in s or "\t" in s:
            i = 0
            while i < len(s) and s[i] not in (" ", "\t"):
                i += 1
            opcode = s[:i]
            operand_text = s[i:].strip()
        else:
            opcode = s
            operand_text = None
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
    "JMP", "JZ", "JNZ", "CALL", "TCALL", "RET",
    "ARGS", "LOAD", "STORE",
    "PRINT", "PRINTU", "PRINTC", "PRINTH", "READ",
    "STRPUSH", "STRLEN", "STRCMP", "STRCAT", "STRSUB",
    "STRPRINT", "STR2INT", "INT2STR",
    "NEW", "HLOAD", "HSTORE", "HSIZE", "HFREE",
    "TRY", "END_TRY", "THROW",
    "SRAND", "RAND",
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
    op_stack: list = [s32(v) for v in initial_args]
    main_frame = Frame(return_pc=-1)
    call_stack: list[Frame] = [main_frame]

    str_pool: dict[int, bytes] = {}
    str_intern: dict[bytes, StringHandle] = {}
    next_str_handle = 1

    heap_pool: dict[int, list[int]] = {}
    next_heap_handle = 1

    rng_state: list[int] = [1]
    rng_seeded = [False]

    exc_stack: list[tuple[int, int, int]] = []

    pc = 0
    n = len(instrs)

    def intern_str(data: bytes) -> StringHandle:
        nonlocal next_str_handle
        if data in str_intern:
            return str_intern[data]
        idx = next_str_handle
        next_str_handle += 1
        handle = StringHandle(idx)
        str_pool[idx] = data
        str_intern[data] = handle
        return handle

    def get_string(v: object, line: int) -> bytes:
        if not _is_str_handle(v) or v.idx not in str_pool:
            raise VMError("invalid handle", line)
        return str_pool[v.idx]

    def get_heap(v: object, line: int) -> list[int]:
        if not _is_heap_handle(v) or v.idx not in heap_pool:
            raise VMError("invalid handle", line)
        return heap_pool[v.idx]

    def pop_value(line: int):
        if not op_stack:
            raise VMError("stack underflow", line)
        return op_stack.pop()

    def pop_int(line: int) -> int:
        v = pop_value(line)
        if not _is_int(v):
            raise VMError("type mismatch", line)
        return v

    while pc < n:
        opcode, operand, line_no = instrs[pc]
        if opcode not in _KNOWN_OPCODES:
            raise VMError(f"unknown opcode: {opcode}", line_no)
        cur_frame = call_stack[-1]

        try:
            if opcode == "PUSH":
                if operand is None:
                    raise VMError("invalid operand", line_no)
                if not INT_OPERAND_RE.match(operand):
                    raise VMError("invalid operand", line_no)
                op_stack.append(s32(int(operand)))
            elif opcode == "POP":
                pop_value(line_no)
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
                b = pop_int(line_no)
                a = pop_int(line_no)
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
                v = pop_int(line_no)
                op_stack.append(s32(-v))
            elif opcode == "NOT_BIT":
                v = pop_int(line_no)
                op_stack.append(s32(u32(~v)))
            elif opcode == "NOT":
                v = pop_int(line_no)
                op_stack.append(1 if v == 0 else 0)
            elif opcode in _BINARY_CMP_OPS:
                b = pop_int(line_no)
                a = pop_int(line_no)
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
                v = pop_int(line_no)
                if v == 0:
                    pc = labels[operand]
                    continue
            elif opcode == "JNZ":
                if operand is None or operand not in labels:
                    raise VMError(f"unknown label: {operand}", line_no)
                v = pop_int(line_no)
                if v != 0:
                    pc = labels[operand]
                    continue
            elif opcode == "CALL" or opcode == "TCALL":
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
                if arg_count > MAX_LOCALS:
                    raise VMError("invalid local index", instrs[target][2])
                if len(op_stack) < arg_count:
                    raise VMError("stack underflow", line_no)
                popped: list[int] = []
                for _ in range(arg_count):
                    popped.append(op_stack.pop())
                popped.reverse()
                if opcode == "TCALL":
                    if len(call_stack) <= 1:
                        raise VMError("tcall from main", line_no)
                    cur_frame.locals = popped[:]
                    pc = target
                    continue
                if len(call_stack) >= CALL_DEPTH_MAX:
                    raise VMError("call stack overflow", line_no)
                new_frame = Frame(return_pc=pc + 1)
                new_frame.locals = popped
                call_stack.append(new_frame)
                pc = target
                continue
            elif opcode == "RET":
                if len(call_stack) <= 1:
                    raise VMError("stack underflow", line_no)
                ret_val = pop_value(line_no)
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
                v = pop_value(line_no)
                _ensure_local(cur_frame, idx, line_no)
                cur_frame.locals[idx] = v
            elif opcode == "PRINT":
                v = pop_int(line_no)
                stdout.write(f"{v}\n")
            elif opcode == "PRINTU":
                v = pop_int(line_no)
                stdout.write(f"{u32(v)}\n")
            elif opcode == "PRINTC":
                v = pop_int(line_no)
                stdout.write(chr(v & 0xFF))
            elif opcode == "PRINTH":
                v = pop_int(line_no)
                stdout.write(f"{u32(v):08x}\n")
            elif opcode == "READ":
                line = stdin.readline()
                if line == "":
                    raise VMError("read failed", line_no)
                line = line.strip()
                if not INT_OPERAND_RE.match(line):
                    raise VMError("read failed", line_no)
                op_stack.append(s32(int(line)))
            elif opcode == "STRPUSH":
                if operand is None:
                    raise VMError("invalid operand", line_no)
                try:
                    data = _parse_str_literal(operand, line_no)
                except ParseError as e:
                    raise VMError(e.msg, e.line)
                op_stack.append(intern_str(data))
            elif opcode == "STRLEN":
                v = pop_value(line_no)
                data = get_string(v, line_no)
                op_stack.append(s32(len(data)))
            elif opcode == "STRCMP":
                b = pop_value(line_no)
                a = pop_value(line_no)
                da = get_string(a, line_no)
                db = get_string(b, line_no)
                if da < db:
                    op_stack.append(-1)
                elif da > db:
                    op_stack.append(1)
                else:
                    op_stack.append(0)
            elif opcode == "STRCAT":
                b = pop_value(line_no)
                a = pop_value(line_no)
                da = get_string(a, line_no)
                db = get_string(b, line_no)
                op_stack.append(intern_str(da + db))
            elif opcode == "STRSUB":
                end = pop_int(line_no)
                start = pop_int(line_no)
                v = pop_value(line_no)
                data = get_string(v, line_no)
                if start < 0 or end < 0 or start > len(data) or end > len(data) or start > end:
                    raise VMError("index out of bounds", line_no)
                op_stack.append(intern_str(data[start:end]))
            elif opcode == "STRPRINT":
                v = pop_value(line_no)
                data = get_string(v, line_no)
                stdout.write(data.decode("utf-8", "replace"))
            elif opcode == "STR2INT":
                v = pop_value(line_no)
                data = get_string(v, line_no)
                txt = data.decode("utf-8", "replace")
                if not INT_OPERAND_RE.match(txt):
                    raise VMError("parse error", line_no)
                op_stack.append(s32(int(txt)))
            elif opcode == "INT2STR":
                v = pop_int(line_no)
                op_stack.append(intern_str(str(v).encode("utf-8")))
            elif opcode == "NEW":
                size = pop_int(line_no)
                if size < 0 or size > HEAP_MAX_CELLS:
                    raise VMError("invalid handle", line_no)
                idx = next_heap_handle
                next_heap_handle += 1
                heap_pool[idx] = [0] * size
                op_stack.append(HeapHandle(idx))
            elif opcode == "HLOAD":
                idx = pop_int(line_no)
                v = pop_value(line_no)
                cells = get_heap(v, line_no)
                if idx < 0 or idx >= len(cells):
                    raise VMError("index out of bounds", line_no)
                op_stack.append(cells[idx])
            elif opcode == "HSTORE":
                val = pop_int(line_no)
                idx = pop_int(line_no)
                v = pop_value(line_no)
                cells = get_heap(v, line_no)
                if idx < 0 or idx >= len(cells):
                    raise VMError("index out of bounds", line_no)
                cells[idx] = val
            elif opcode == "HSIZE":
                v = pop_value(line_no)
                cells = get_heap(v, line_no)
                op_stack.append(s32(len(cells)))
            elif opcode == "HFREE":
                v = pop_value(line_no)
                if not _is_heap_handle(v) or v.idx not in heap_pool:
                    raise VMError("invalid handle", line_no)
                del heap_pool[v.idx]
            elif opcode == "TRY":
                if operand is None or operand not in labels:
                    raise VMError(f"unknown label: {operand}", line_no)
                exc_stack.append((labels[operand], len(op_stack), len(call_stack)))
            elif opcode == "END_TRY":
                if not exc_stack:
                    raise VMError("end_try without try", line_no)
                exc_stack.pop()
            elif opcode == "THROW":
                v = pop_int(line_no)
                raise ThrowSignal(v)
            elif opcode == "SRAND":
                seed = pop_int(line_no)
                rng_state[0] = u32(seed) if u32(seed) != 0 else 1
                rng_seeded[0] = True
            elif opcode == "RAND":
                if not rng_seeded[0]:
                    raise VMError("rng not seeded", line_no)
                state = rng_state[0]
                state ^= (state << 13) & MASK32
                state &= MASK32
                state ^= (state >> 17)
                state ^= (state << 5) & MASK32
                state &= MASK32
                rng_state[0] = state
                op_stack.append(s32(state))
            elif opcode == "HALT":
                v = pop_int(line_no)
                return v & 0xFF
            pc += 1
        except ThrowSignal as ts:
            if not exc_stack:
                raise VMError("uncaught throw", line_no)
            handler_pc, saved_op_depth, saved_call_depth = exc_stack.pop()
            while len(call_stack) > saved_call_depth:
                call_stack.pop()
            while len(op_stack) > saved_op_depth:
                op_stack.pop()
            op_stack.append(ts.value)
            pc = handler_pc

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
