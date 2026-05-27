"""Pytest suite for the `plutovm` PlutoVM v1 interpreter built by the agent.

Each test writes a tiny `.pvm` program to tmp_path, runs `plutovm` against
it, and asserts on stdout / stderr / exit code.  The tests are deliberately
small and targeted so that a failure pinpoints a single semantic.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

import pytest

BIN = os.environ.get("PLUTOVM_BIN", "/usr/local/bin/plutovm")


def _run(
    tmp_path: Path,
    src: str,
    *,
    args: list[str] | None = None,
    stdin: str = "",
    check_exit: int | None = 0,
) -> subprocess.CompletedProcess:
    assert os.path.isfile(BIN), (
        f"plutovm binary not found at {BIN}; the agent has not built it yet"
    )
    prog = tmp_path / "prog.pvm"
    prog.write_text(src)
    cmd = [BIN, str(prog)]
    for a in args or []:
        cmd += ["--arg", str(a)]
    proc = subprocess.run(
        cmd, input=stdin, capture_output=True, text=True, timeout=30
    )
    if check_exit is not None:
        assert proc.returncode == check_exit, (
            f"plutovm exited with {proc.returncode}, expected {check_exit}\n"
            f"src:\n{src}\nstdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
        )
    return proc


def test_help_mentions_program_name() -> None:
    proc = subprocess.run([BIN, "--help"], capture_output=True, text=True, timeout=15)
    assert proc.returncode == 0
    text = (proc.stdout + proc.stderr).lower()
    assert "plutovm" in text
    assert "usage" in text


def test_binary_executable() -> None:
    assert os.path.isfile(BIN)
    assert os.access(BIN, os.X_OK)


def test_push_print(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 42\nPRINT\n")
    assert p.stdout == "42\n"


def test_push_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -7\nPRINT\n")
    assert p.stdout == "-7\n"


def test_pop(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 2\nPOP\nPRINT\n")
    assert p.stdout == "1\n"


def test_dup(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nDUP\nADD\nPRINT\n")
    assert p.stdout == "10\n"


def test_swap(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 2\nSWAP\nPRINT\nPRINT\n")
    assert p.stdout == "1\n2\n"


def test_over(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nPUSH 9\nOVER\nPRINT\nPRINT\nPRINT\n")
    assert p.stdout == "7\n9\n7\n"


def test_rot(tmp_path: Path) -> None:
    p = _run(
        tmp_path,
        "PUSH 1\nPUSH 2\nPUSH 3\nROT\nPRINT\nPRINT\nPRINT\n",
    )
    assert p.stdout == "1\n3\n2\n"


def test_add(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 3\nPUSH 4\nADD\nPRINT\n")
    assert p.stdout == "7\n"


def test_sub(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 10\nPUSH 3\nSUB\nPRINT\n")
    assert p.stdout == "7\n"


def test_mul(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 6\nPUSH 7\nMUL\nPRINT\n")
    assert p.stdout == "42\n"


def test_div_positive(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nPUSH 2\nDIV\nPRINT\n")
    assert p.stdout == "3\n"


def test_div_neg_dividend_truncates_toward_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -7\nPUSH 2\nDIV\nPRINT\n")
    assert p.stdout == "-3\n"


def test_div_neg_divisor_truncates_toward_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nPUSH -2\nDIV\nPRINT\n")
    assert p.stdout == "-3\n"


def test_div_both_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -7\nPUSH -2\nDIV\nPRINT\n")
    assert p.stdout == "3\n"


def test_mod_positive(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nPUSH 2\nMOD\nPRINT\n")
    assert p.stdout == "1\n"


def test_mod_neg_dividend(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -7\nPUSH 2\nMOD\nPRINT\n")
    assert p.stdout == "-1\n"


def test_mod_neg_divisor(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nPUSH -2\nMOD\nPRINT\n")
    assert p.stdout == "1\n"


def test_neg(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nNEG\nPRINT\n")
    assert p.stdout == "-5\n"


def test_overflow_int_max_plus_one(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 2147483647\nPUSH 1\nADD\nPRINT\n")
    assert p.stdout == "-2147483648\n"


def test_underflow_int_min_minus_one(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -2147483648\nPUSH 1\nSUB\nPRINT\n")
    assert p.stdout == "2147483647\n"


def test_neg_int_min_is_int_min(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -2147483648\nNEG\nPRINT\n")
    assert p.stdout == "-2147483648\n"


def test_mul_overflow(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 65536\nPUSH 65536\nMUL\nPRINT\n")
    assert p.stdout == "0\n"


def test_and(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 12\nPUSH 10\nAND\nPRINT\n")
    assert p.stdout == "8\n"


def test_or(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 12\nPUSH 10\nOR\nPRINT\n")
    assert p.stdout == "14\n"


def test_xor(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 12\nPUSH 10\nXOR\nPRINT\n")
    assert p.stdout == "6\n"


def test_not_bit_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 0\nNOT_BIT\nPRINT\n")
    assert p.stdout == "-1\n"


def test_not_bit_one(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nNOT_BIT\nPRINT\n")
    assert p.stdout == "-2\n"


def test_shl_basic(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 4\nSHL\nPRINT\n")
    assert p.stdout == "16\n"


def test_shl_count_masks_to_5_bits(tmp_path: Path) -> None:
    # 32 & 0x1F == 0, so SHL 32 is a no-op.
    p = _run(tmp_path, "PUSH 1\nPUSH 32\nSHL\nPRINT\n")
    assert p.stdout == "1\n"


def test_shl_into_sign_bit(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 31\nSHL\nPRINT\n")
    assert p.stdout == "-2147483648\n"


def test_shr_arithmetic_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -8\nPUSH 1\nSHR\nPRINT\n")
    assert p.stdout == "-4\n"


def test_shr_arithmetic_int_min(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -2147483648\nPUSH 31\nSHR\nPRINT\n")
    assert p.stdout == "-1\n"


def test_ushr_logical_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nPUSH 1\nUSHR\nPRINT\n")
    assert p.stdout == "2147483647\n"


def test_ushr_full_int_min(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -2147483648\nPUSH 31\nUSHR\nPRINT\n")
    assert p.stdout == "1\n"


def test_eq_true(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nPUSH 5\nEQ\nPRINT\n")
    assert p.stdout == "1\n"


def test_ne_false(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nPUSH 5\nNE\nPRINT\n")
    assert p.stdout == "0\n"


def test_lt_signed_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nPUSH 1\nLT\nPRINT\n")
    assert p.stdout == "1\n"


def test_lt_u_neg_one_is_max(tmp_path: Path) -> None:
    # Signed -1 vs 1: unsigned 0xFFFFFFFF > 1, so LT_U is false (0).
    p = _run(tmp_path, "PUSH -1\nPUSH 1\nLT_U\nPRINT\n")
    assert p.stdout == "0\n"


def test_gt_u_neg_one_is_max(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nPUSH 1\nGT_U\nPRINT\n")
    assert p.stdout == "1\n"


def test_le_ge(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 3\nPUSH 3\nLE\nPRINT\nPUSH 3\nPUSH 4\nGE\nPRINT\n")
    assert p.stdout == "1\n0\n"


def test_logical_not(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 0\nNOT\nPRINT\nPUSH 7\nNOT\nPRINT\n")
    assert p.stdout == "1\n0\n"


def test_jmp(tmp_path: Path) -> None:
    src = (
        "JMP skip\n"
        "PUSH 999\n"
        "PRINT\n"
        "skip:\n"
        "PUSH 7\n"
        "PRINT\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "7\n"


def test_jz_taken(tmp_path: Path) -> None:
    src = (
        "PUSH 0\n"
        "JZ end\n"
        "PUSH 1\n"
        "PRINT\n"
        "end:\n"
        "PUSH 2\n"
        "PRINT\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "2\n"


def test_jnz_not_taken(tmp_path: Path) -> None:
    src = (
        "PUSH 0\n"
        "JNZ skipped\n"
        "PUSH 5\n"
        "PRINT\n"
        "JMP done\n"
        "skipped:\n"
        "PUSH 99\n"
        "PRINT\n"
        "done:\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "5\n"


def test_call_ret_simple(tmp_path: Path) -> None:
    src = (
        "PUSH 3\n"
        "PUSH 4\n"
        "CALL add2\n"
        "PRINT\n"
        "JMP end\n"
        "add2:\n"
        "ARGS 2\n"
        "LOAD 0\n"
        "LOAD 1\n"
        "ADD\n"
        "RET\n"
        "end:\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "7\n"


def test_call_argument_order(tmp_path: Path) -> None:
    # Caller pushes 100 then 200; locals[0]==100 (first push), locals[1]==200.
    src = (
        "PUSH 100\n"
        "PUSH 200\n"
        "CALL diff\n"
        "PRINT\n"
        "JMP end\n"
        "diff:\n"
        "ARGS 2\n"
        "LOAD 0\n"
        "LOAD 1\n"
        "SUB\n"
        "RET\n"
        "end:\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "-100\n"


def test_factorial_recursive(tmp_path: Path) -> None:
    src = (
        "PUSH 6\n"
        "CALL fact\n"
        "PRINT\n"
        "JMP end\n"
        "fact:\n"
        "ARGS 1\n"
        "LOAD 0\n"
        "PUSH 1\n"
        "LE\n"
        "JZ recurse\n"
        "PUSH 1\n"
        "RET\n"
        "recurse:\n"
        "LOAD 0\n"
        "LOAD 0\n"
        "PUSH 1\n"
        "SUB\n"
        "CALL fact\n"
        "MUL\n"
        "RET\n"
        "end:\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "720\n"


def test_fibonacci_recursive(tmp_path: Path) -> None:
    src = (
        "PUSH 10\n"
        "CALL fib\n"
        "PRINT\n"
        "JMP end\n"
        "fib:\n"
        "ARGS 1\n"
        "LOAD 0\n"
        "PUSH 2\n"
        "LT\n"
        "JZ rec\n"
        "LOAD 0\n"
        "RET\n"
        "rec:\n"
        "LOAD 0\n"
        "PUSH 1\n"
        "SUB\n"
        "CALL fib\n"
        "LOAD 0\n"
        "PUSH 2\n"
        "SUB\n"
        "CALL fib\n"
        "ADD\n"
        "RET\n"
        "end:\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "55\n"


def test_load_default_zero(tmp_path: Path) -> None:
    src = "LOAD 5\nPRINT\n"
    p = _run(tmp_path, src)
    assert p.stdout == "0\n"


def test_store_then_load(tmp_path: Path) -> None:
    src = "PUSH 42\nSTORE 7\nLOAD 7\nPRINT\n"
    p = _run(tmp_path, src)
    assert p.stdout == "42\n"


def test_printu_negative_one_is_max(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nPRINTU\n")
    assert p.stdout == "4294967295\n"


def test_printc_ascii(tmp_path: Path) -> None:
    src = (
        "PUSH 72\nPRINTC\n"
        "PUSH 105\nPRINTC\n"
        "PUSH 33\nPRINTC\n"
        "PUSH 10\nPRINTC\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "Hi!\n"


def test_printc_low_byte_only(tmp_path: Path) -> None:
    # 0x141 & 0xFF == 0x41 == 'A'
    p = _run(tmp_path, "PUSH 321\nPRINTC\n")
    assert p.stdout == "A"


def test_printh_zero_padded(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 26\nPRINTH\n")
    assert p.stdout == "0000001a\n"


def test_printh_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nPRINTH\n")
    assert p.stdout == "ffffffff\n"


def test_read_decimal(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nREAD\nADD\nPRINT\n", stdin="3\n4\n")
    assert p.stdout == "7\n"


def test_halt_exit_code(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nHALT\n", check_exit=7)
    assert p.stdout == ""


def test_halt_exit_code_low_byte_only(tmp_path: Path) -> None:
    # 0x102 & 0xFF == 0x02
    p = _run(tmp_path, "PUSH 258\nHALT\n", check_exit=2)


def test_fallthrough_exit_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 2\nADD\nPRINT\n", check_exit=0)
    assert p.stdout == "3\n"


def test_arg_flag(tmp_path: Path) -> None:
    p = _run(tmp_path, "ADD\nPRINT\n", args=[10, 20])
    assert p.stdout == "30\n"


def test_arg_flag_left_to_right(tmp_path: Path) -> None:
    # First --arg goes deepest; SUB pops top minus second-from-top.
    # Stack after pushes: bottom=5, top=2.  SUB: 5 - 2 = 3.
    p = _run(tmp_path, "SUB\nPRINT\n", args=[5, 2])
    assert p.stdout == "3\n"


def test_comments_ignored(tmp_path: Path) -> None:
    src = (
        "; full-line comment\n"
        "PUSH 1 ; trailing comment\n"
        "PUSH 2\n"
        "ADD ; another\n"
        "PRINT\n"
    )
    p = _run(tmp_path, src)
    assert p.stdout == "3\n"


def test_blank_lines_ignored(tmp_path: Path) -> None:
    src = "\n\nPUSH 1\n\n\nPUSH 2\n\nADD\n\nPRINT\n\n"
    p = _run(tmp_path, src)
    assert p.stdout == "3\n"


def test_error_divide_by_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nPUSH 0\nDIV\nPRINT\n", check_exit=1)
    assert p.stdout == ""
    assert p.stderr.strip() == "ERROR: divide by zero at line 3"


def test_error_mod_by_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nPUSH 0\nMOD\nPRINT\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: divide by zero at line 3"


def test_error_stack_underflow(tmp_path: Path) -> None:
    p = _run(tmp_path, "POP\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: stack underflow at line 1"


def test_error_unknown_opcode(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nFOO\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: unknown opcode: FOO at line 2"


def test_error_unknown_label(tmp_path: Path) -> None:
    p = _run(tmp_path, "JMP nowhere\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: unknown label: nowhere at line 1"


def test_error_invalid_operand(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH abc\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: invalid operand at line 1"


def test_error_invalid_local_index(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nSTORE 999\n", check_exit=1)
    assert p.stderr.strip() == "ERROR: invalid local index at line 2"


def test_error_duplicate_label(tmp_path: Path) -> None:
    src = "lbl:\nPUSH 1\nlbl:\nPUSH 2\n"
    p = _run(tmp_path, src, check_exit=1)
    assert p.stderr.strip() == "ERROR: duplicate label: lbl at line 3"


def test_error_call_stack_overflow(tmp_path: Path) -> None:
    # A trivial recursion that never terminates: should overflow at depth 1001.
    src = (
        "CALL forever\n"
        "forever:\n"
        "ARGS 0\n"
        "CALL forever\n"
        "RET\n"
    )
    p = _run(tmp_path, src, check_exit=1)
    assert "ERROR: call stack overflow" in p.stderr


def test_error_read_eof(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nPRINT\n", stdin="", check_exit=1)
    assert p.stderr.strip() == "ERROR: read failed at line 1"


def test_line_number_uses_source_lines(tmp_path: Path) -> None:
    # Blank lines and comments still bump the source line counter; the
    # error must reference line 5 where DIV actually appears.
    src = (
        "; comment\n"
        "\n"
        "PUSH 1\n"
        "PUSH 0\n"
        "DIV\n"
    )
    p = _run(tmp_path, src, check_exit=1)
    assert p.stderr.strip() == "ERROR: divide by zero at line 5"
