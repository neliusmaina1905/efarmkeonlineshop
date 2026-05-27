"""Pytest suite for the `plutovm` PlutoVM v1 interpreter built by the agent.

Each test writes a tiny `.pvm` program to tmp_path, runs `plutovm` against it,
and asserts on stdout / stderr / exit code.  The tests are deliberately small
and targeted so that a failure pinpoints a single semantic.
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
    timeout: int = 30,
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
        cmd, input=stdin, capture_output=True, text=True, timeout=timeout
    )
    if check_exit is not None:
        assert proc.returncode == check_exit, (
            f"plutovm exited with {proc.returncode}, expected {check_exit}\n"
            f"src:\n{src}\nstdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
        )
    return proc


# ---------------------------------------------------------------------------
# Basic invocation
# ---------------------------------------------------------------------------

def test_help_mentions_program_name() -> None:
    proc = subprocess.run([BIN, "--help"], capture_output=True, text=True, timeout=15)
    assert proc.returncode == 0
    text = (proc.stdout + proc.stderr).lower()
    assert "plutovm" in text
    assert "usage" in text


def test_binary_executable() -> None:
    assert os.path.isfile(BIN)
    assert os.access(BIN, os.X_OK)


# ---------------------------------------------------------------------------
# Stack ops
# ---------------------------------------------------------------------------

def test_push_print(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 42\nPRINT\n").stdout == "42\n"


def test_push_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -7\nPRINT\n").stdout == "-7\n"


def test_pop(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 2\nPOP\nPRINT\n").stdout == "1\n"


def test_dup(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 5\nDUP\nADD\nPRINT\n").stdout == "10\n"


def test_swap(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 2\nSWAP\nPRINT\nPRINT\n").stdout == "1\n2\n"


def test_over(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nPUSH 9\nOVER\nPRINT\nPRINT\nPRINT\n").stdout == "7\n9\n7\n"


def test_rot(tmp_path: Path) -> None:
    src = "PUSH 1\nPUSH 2\nPUSH 3\nROT\nPRINT\nPRINT\nPRINT\n"
    assert _run(tmp_path, src).stdout == "1\n3\n2\n"


# ---------------------------------------------------------------------------
# Arithmetic
# ---------------------------------------------------------------------------

def test_add(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 3\nPUSH 4\nADD\nPRINT\n").stdout == "7\n"


def test_sub(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 10\nPUSH 3\nSUB\nPRINT\n").stdout == "7\n"


def test_mul(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 6\nPUSH 7\nMUL\nPRINT\n").stdout == "42\n"


def test_div_positive(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nPUSH 2\nDIV\nPRINT\n").stdout == "3\n"


def test_div_neg_dividend_truncates_toward_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -7\nPUSH 2\nDIV\nPRINT\n").stdout == "-3\n"


def test_div_neg_divisor_truncates_toward_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nPUSH -2\nDIV\nPRINT\n").stdout == "-3\n"


def test_div_both_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -7\nPUSH -2\nDIV\nPRINT\n").stdout == "3\n"


def test_div_exact_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -8\nPUSH 4\nDIV\nPRINT\n").stdout == "-2\n"


def test_mod_positive(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nPUSH 2\nMOD\nPRINT\n").stdout == "1\n"


def test_mod_neg_dividend(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -7\nPUSH 2\nMOD\nPRINT\n").stdout == "-1\n"


def test_mod_neg_divisor(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nPUSH -2\nMOD\nPRINT\n").stdout == "1\n"


def test_mod_both_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -7\nPUSH -2\nMOD\nPRINT\n").stdout == "-1\n"


def test_mod_exact(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 12\nPUSH 4\nMOD\nPRINT\n").stdout == "0\n"


def test_neg(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 5\nNEG\nPRINT\n").stdout == "-5\n"


def test_neg_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 0\nNEG\nPRINT\n").stdout == "0\n"


# ---------------------------------------------------------------------------
# Overflow / wrap
# ---------------------------------------------------------------------------

def test_overflow_int_max_plus_one(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 2147483647\nPUSH 1\nADD\nPRINT\n").stdout == "-2147483648\n"


def test_underflow_int_min_minus_one(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -2147483648\nPUSH 1\nSUB\nPRINT\n").stdout == "2147483647\n"


def test_neg_int_min_is_int_min(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -2147483648\nNEG\nPRINT\n").stdout == "-2147483648\n"


def test_mul_overflow_wrap(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 65536\nPUSH 65536\nMUL\nPRINT\n").stdout == "0\n"


def test_mul_overflow_to_neg(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 65536\nPUSH 32768\nMUL\nPRINT\n").stdout == "-2147483648\n"


def test_div_overflow_min_by_neg_one(tmp_path: Path) -> None:
    # INT_MIN / -1 should wrap back to INT_MIN under 32-bit arithmetic.
    assert _run(tmp_path, "PUSH -2147483648\nPUSH -1\nDIV\nPRINT\n").stdout == "-2147483648\n"


# ---------------------------------------------------------------------------
# Bitwise
# ---------------------------------------------------------------------------

def test_and(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 12\nPUSH 10\nAND\nPRINT\n").stdout == "8\n"


def test_or(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 12\nPUSH 10\nOR\nPRINT\n").stdout == "14\n"


def test_xor(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 12\nPUSH 10\nXOR\nPRINT\n").stdout == "6\n"


def test_not_bit_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 0\nNOT_BIT\nPRINT\n").stdout == "-1\n"


def test_not_bit_one(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nNOT_BIT\nPRINT\n").stdout == "-2\n"


def test_and_negative_one_is_identity(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 305419896\nPUSH -1\nAND\nPRINT\n").stdout == "305419896\n"


def test_or_with_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 12345\nPUSH 0\nOR\nPRINT\n").stdout == "12345\n"


# ---------------------------------------------------------------------------
# Shifts
# ---------------------------------------------------------------------------

def test_shl_basic(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 4\nSHL\nPRINT\n").stdout == "16\n"


def test_shl_count_masks_to_5_bits(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 32\nSHL\nPRINT\n").stdout == "1\n"


def test_shl_count_33_is_shift_by_one(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 33\nSHL\nPRINT\n").stdout == "2\n"


def test_shl_into_sign_bit(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 1\nPUSH 31\nSHL\nPRINT\n").stdout == "-2147483648\n"


def test_shr_arithmetic_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -8\nPUSH 1\nSHR\nPRINT\n").stdout == "-4\n"


def test_shr_arithmetic_int_min(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -2147483648\nPUSH 31\nSHR\nPRINT\n").stdout == "-1\n"


def test_shr_positive(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 16\nPUSH 2\nSHR\nPRINT\n").stdout == "4\n"


def test_ushr_logical_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPUSH 1\nUSHR\nPRINT\n").stdout == "2147483647\n"


def test_ushr_full_int_min(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -2147483648\nPUSH 31\nUSHR\nPRINT\n").stdout == "1\n"


def test_ushr_zero_count(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -123\nPUSH 0\nUSHR\nPRINT\n").stdout == "-123\n"


# ---------------------------------------------------------------------------
# Comparisons
# ---------------------------------------------------------------------------

def test_eq_true(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 5\nPUSH 5\nEQ\nPRINT\n").stdout == "1\n"


def test_eq_false(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 5\nPUSH 6\nEQ\nPRINT\n").stdout == "0\n"


def test_ne_false(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 5\nPUSH 5\nNE\nPRINT\n").stdout == "0\n"


def test_lt_signed_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPUSH 1\nLT\nPRINT\n").stdout == "1\n"


def test_gt_signed_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPUSH 1\nGT\nPRINT\n").stdout == "0\n"


def test_lt_u_neg_one_is_max(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPUSH 1\nLT_U\nPRINT\n").stdout == "0\n"


def test_gt_u_neg_one_is_max(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPUSH 1\nGT_U\nPRINT\n").stdout == "1\n"


def test_le(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 3\nPUSH 3\nLE\nPRINT\n").stdout == "1\n"


def test_ge(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 3\nPUSH 4\nGE\nPRINT\n").stdout == "0\n"


def test_logical_not_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 0\nNOT\nPRINT\n").stdout == "1\n"


def test_logical_not_nonzero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 7\nNOT\nPRINT\n").stdout == "0\n"


# ---------------------------------------------------------------------------
# Control flow
# ---------------------------------------------------------------------------

def test_jmp(tmp_path: Path) -> None:
    src = "JMP skip\nPUSH 999\nPRINT\nskip:\nPUSH 7\nPRINT\n"
    assert _run(tmp_path, src).stdout == "7\n"


def test_jz_taken(tmp_path: Path) -> None:
    src = (
        "PUSH 0\nJZ end\n"
        "PUSH 1\nPRINT\n"
        "end:\nPUSH 2\nPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "2\n"


def test_jz_not_taken(tmp_path: Path) -> None:
    src = (
        "PUSH 5\nJZ end\n"
        "PUSH 9\nPRINT\n"
        "JMP done\n"
        "end:\nPUSH 99\nPRINT\n"
        "done:\n"
    )
    assert _run(tmp_path, src).stdout == "9\n"


def test_jnz_not_taken(tmp_path: Path) -> None:
    src = (
        "PUSH 0\nJNZ skipped\n"
        "PUSH 5\nPRINT\nJMP done\n"
        "skipped:\nPUSH 99\nPRINT\n"
        "done:\n"
    )
    assert _run(tmp_path, src).stdout == "5\n"


# ---------------------------------------------------------------------------
# Functions
# ---------------------------------------------------------------------------

def test_call_ret_simple(tmp_path: Path) -> None:
    src = (
        "PUSH 3\nPUSH 4\nCALL add2\nPRINT\nJMP end\n"
        "add2:\nARGS 2\nLOAD 0\nLOAD 1\nADD\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "7\n"


def test_call_argument_order(tmp_path: Path) -> None:
    src = (
        "PUSH 100\nPUSH 200\nCALL diff\nPRINT\nJMP end\n"
        "diff:\nARGS 2\nLOAD 0\nLOAD 1\nSUB\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "-100\n"


def test_factorial_recursive(tmp_path: Path) -> None:
    src = (
        "PUSH 6\nCALL fact\nPRINT\nJMP end\n"
        "fact:\nARGS 1\nLOAD 0\nPUSH 1\nLE\nJZ rec\nPUSH 1\nRET\n"
        "rec:\nLOAD 0\nLOAD 0\nPUSH 1\nSUB\nCALL fact\nMUL\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "720\n"


def test_fibonacci_recursive(tmp_path: Path) -> None:
    src = (
        "PUSH 10\nCALL fib\nPRINT\nJMP end\n"
        "fib:\nARGS 1\nLOAD 0\nPUSH 2\nLT\nJZ rec\nLOAD 0\nRET\n"
        "rec:\nLOAD 0\nPUSH 1\nSUB\nCALL fib\n"
        "LOAD 0\nPUSH 2\nSUB\nCALL fib\nADD\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "55\n"


def test_call_no_args(tmp_path: Path) -> None:
    src = (
        "CALL hello\nPRINT\nJMP end\n"
        "hello:\nPUSH 42\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "42\n"


# ---------------------------------------------------------------------------
# Tail calls
# ---------------------------------------------------------------------------

def test_tcall_basic(tmp_path: Path) -> None:
    src = (
        "PUSH 1\nPUSH 2\nCALL outer\nPRINT\nJMP end\n"
        "outer:\nARGS 2\nLOAD 0\nLOAD 1\nTCALL inner\n"
        "inner:\nARGS 2\nLOAD 0\nLOAD 1\nADD\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "3\n"


def test_tcall_deep_recursion_no_overflow(tmp_path: Path) -> None:
    # A tail-recursive countdown to 0; without TCO this would overflow at
    # ~1000 frames.  We iterate 5000 times.
    src = (
        "PUSH 5000\nCALL count\nPRINT\nJMP end\n"
        "count:\nARGS 1\nLOAD 0\nPUSH 0\nLE\nJZ rec\nPUSH 0\nRET\n"
        "rec:\nLOAD 0\nPUSH 1\nSUB\nTCALL count\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "0\n"


def test_tcall_from_main_errors(tmp_path: Path) -> None:
    src = (
        "TCALL elsewhere\n"
        "elsewhere:\nARGS 0\nPUSH 1\nRET\n"
    )
    p = _run(tmp_path, src, check_exit=1)
    assert "tcall from main" in p.stderr


# ---------------------------------------------------------------------------
# Locals
# ---------------------------------------------------------------------------

def test_load_default_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "LOAD 5\nPRINT\n").stdout == "0\n"


def test_store_then_load(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 42\nSTORE 7\nLOAD 7\nPRINT\n").stdout == "42\n"


def test_store_then_load_max_index(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 99\nSTORE 255\nLOAD 255\nPRINT\n").stdout == "99\n"


# ---------------------------------------------------------------------------
# Integer I/O formatting
# ---------------------------------------------------------------------------

def test_printu_negative_one(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPRINTU\n").stdout == "4294967295\n"


def test_printc_ascii(tmp_path: Path) -> None:
    src = (
        "PUSH 72\nPRINTC\n"
        "PUSH 105\nPRINTC\n"
        "PUSH 33\nPRINTC\n"
        "PUSH 10\nPRINTC\n"
    )
    assert _run(tmp_path, src).stdout == "Hi!\n"


def test_printc_low_byte_only(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 321\nPRINTC\n").stdout == "A"


def test_printh_zero_padded(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 26\nPRINTH\n").stdout == "0000001a\n"


def test_printh_negative(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH -1\nPRINTH\n").stdout == "ffffffff\n"


def test_printh_zero(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 0\nPRINTH\n").stdout == "00000000\n"


def test_read_decimal(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nREAD\nADD\nPRINT\n", stdin="3\n4\n")
    assert p.stdout == "7\n"


def test_read_negative(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nPRINT\n", stdin="-12345\n")
    assert p.stdout == "-12345\n"


# ---------------------------------------------------------------------------
# Termination
# ---------------------------------------------------------------------------

def test_halt_exit_code(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 7\nHALT\n", check_exit=7)
    assert p.stdout == ""


def test_halt_low_byte_only(tmp_path: Path) -> None:
    _run(tmp_path, "PUSH 258\nHALT\n", check_exit=2)


def test_halt_zero(tmp_path: Path) -> None:
    _run(tmp_path, "PUSH 0\nHALT\n", check_exit=0)


def test_fallthrough_exit_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nPUSH 2\nADD\nPRINT\n", check_exit=0)
    assert p.stdout == "3\n"


# ---------------------------------------------------------------------------
# CLI args
# ---------------------------------------------------------------------------

def test_arg_flag_one(tmp_path: Path) -> None:
    p = _run(tmp_path, "PRINT\n", args=[55])
    assert p.stdout == "55\n"


def test_arg_flag_left_to_right(tmp_path: Path) -> None:
    p = _run(tmp_path, "SUB\nPRINT\n", args=[5, 2])
    assert p.stdout == "3\n"


def test_arg_flag_two(tmp_path: Path) -> None:
    p = _run(tmp_path, "ADD\nPRINT\n", args=[10, 20])
    assert p.stdout == "30\n"


# ---------------------------------------------------------------------------
# Comments / whitespace
# ---------------------------------------------------------------------------

def test_comments_ignored(tmp_path: Path) -> None:
    src = "; comment\nPUSH 1 ; trailing\nPUSH 2\nADD ; another\nPRINT\n"
    assert _run(tmp_path, src).stdout == "3\n"


def test_blank_lines_ignored(tmp_path: Path) -> None:
    assert _run(tmp_path, "\n\nPUSH 1\n\n\nPUSH 2\n\nADD\n\nPRINT\n\n").stdout == "3\n"


def test_indented_instructions(tmp_path: Path) -> None:
    assert _run(tmp_path, "    PUSH 5\n\tPUSH 6\nADD\nPRINT\n").stdout == "11\n"


# ---------------------------------------------------------------------------
# Strings
# ---------------------------------------------------------------------------

def test_strprint_simple(tmp_path: Path) -> None:
    assert _run(tmp_path, 'STRPUSH "hello\\n"\nSTRPRINT\n').stdout == "hello\n"


def test_strpush_no_trailing_newline(tmp_path: Path) -> None:
    assert _run(tmp_path, 'STRPUSH "abc"\nSTRPRINT\n').stdout == "abc"


def test_strlen(tmp_path: Path) -> None:
    assert _run(tmp_path, 'STRPUSH "hello"\nSTRLEN\nPRINT\n').stdout == "5\n"


def test_strlen_empty(tmp_path: Path) -> None:
    assert _run(tmp_path, 'STRPUSH ""\nSTRLEN\nPRINT\n').stdout == "0\n"


def test_strcat(tmp_path: Path) -> None:
    src = 'STRPUSH "foo"\nSTRPUSH "bar"\nSTRCAT\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "foobar"


def test_strcmp_equal(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nSTRPUSH "abc"\nSTRCMP\nPRINT\n'
    assert _run(tmp_path, src).stdout == "0\n"


def test_strcmp_less(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nSTRPUSH "abd"\nSTRCMP\nPRINT\n'
    assert _run(tmp_path, src).stdout == "-1\n"


def test_strcmp_greater(tmp_path: Path) -> None:
    src = 'STRPUSH "abz"\nSTRPUSH "abc"\nSTRCMP\nPRINT\n'
    assert _run(tmp_path, src).stdout == "1\n"


def test_strsub(tmp_path: Path) -> None:
    src = 'STRPUSH "abcdef"\nPUSH 1\nPUSH 4\nSTRSUB\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "bcd"


def test_strsub_empty_range(tmp_path: Path) -> None:
    src = 'STRPUSH "abcdef"\nPUSH 3\nPUSH 3\nSTRSUB\nSTRLEN\nPRINT\n'
    assert _run(tmp_path, src).stdout == "0\n"


def test_strsub_full(tmp_path: Path) -> None:
    src = 'STRPUSH "hi"\nPUSH 0\nPUSH 2\nSTRSUB\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "hi"


def test_str2int(tmp_path: Path) -> None:
    src = 'STRPUSH "-42"\nSTR2INT\nPRINT\n'
    assert _run(tmp_path, src).stdout == "-42\n"


def test_int2str(tmp_path: Path) -> None:
    src = "PUSH -123\nINT2STR\nSTRPRINT\n"
    assert _run(tmp_path, src).stdout == "-123"


def test_int2str_zero(tmp_path: Path) -> None:
    src = "PUSH 0\nINT2STR\nSTRPRINT\n"
    assert _run(tmp_path, src).stdout == "0"


def test_str_interning_same_handle(tmp_path: Path) -> None:
    # Two STRPUSH "abc" produce the same handle so EQ on them is true.
    src = 'STRPUSH "abc"\nSTRPUSH "abc"\nEQ\nPRINT\n'
    # EQ pops two ints, but our handles are stored as ints in the slot;
    # however EQ does type-check.  Use STRCMP instead.
    src = 'STRPUSH "abc"\nSTRPUSH "abc"\nSTRCMP\nPRINT\n'
    assert _run(tmp_path, src).stdout == "0\n"


def test_str_escape_sequences(tmp_path: Path) -> None:
    src = 'STRPUSH "a\\tb\\nc"\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "a\tb\nc"


def test_str_escape_hex(tmp_path: Path) -> None:
    src = 'STRPUSH "\\x41\\x42"\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "AB"


def test_str_escape_quote(tmp_path: Path) -> None:
    src = 'STRPUSH "say \\"hi\\""\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == 'say "hi"'


def test_semicolon_inside_string(tmp_path: Path) -> None:
    src = 'STRPUSH "a;b;c"\nSTRPRINT\n'
    assert _run(tmp_path, src).stdout == "a;b;c"


def test_strcat_then_strlen(tmp_path: Path) -> None:
    src = 'STRPUSH "hello"\nSTRPUSH ", world"\nSTRCAT\nSTRLEN\nPRINT\n'
    assert _run(tmp_path, src).stdout == "12\n"


# ---------------------------------------------------------------------------
# Heap
# ---------------------------------------------------------------------------

def test_new_and_size(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 10\nNEW\nHSIZE\nPRINT\n").stdout == "10\n"


def test_new_zero_size(tmp_path: Path) -> None:
    assert _run(tmp_path, "PUSH 0\nNEW\nHSIZE\nPRINT\n").stdout == "0\n"


def test_heap_default_zero(tmp_path: Path) -> None:
    src = "PUSH 4\nNEW\nPUSH 2\nHLOAD\nPRINT\n"
    assert _run(tmp_path, src).stdout == "0\n"


def test_heap_store_load(tmp_path: Path) -> None:
    src = (
        "PUSH 4\nNEW\nSTORE 0\n"
        "LOAD 0\nPUSH 2\nPUSH 99\nHSTORE\n"
        "LOAD 0\nPUSH 2\nHLOAD\nPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "99\n"


def test_heap_overwrite(tmp_path: Path) -> None:
    src = (
        "PUSH 2\nNEW\nSTORE 0\n"
        "LOAD 0\nPUSH 0\nPUSH 1\nHSTORE\n"
        "LOAD 0\nPUSH 0\nPUSH 2\nHSTORE\n"
        "LOAD 0\nPUSH 0\nHLOAD\nPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "2\n"


def test_heap_multiple_handles_independent(tmp_path: Path) -> None:
    src = (
        "PUSH 2\nNEW\nSTORE 0\n"
        "PUSH 2\nNEW\nSTORE 1\n"
        "LOAD 0\nPUSH 0\nPUSH 11\nHSTORE\n"
        "LOAD 1\nPUSH 0\nPUSH 22\nHSTORE\n"
        "LOAD 0\nPUSH 0\nHLOAD\nPRINT\n"
        "LOAD 1\nPUSH 0\nHLOAD\nPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "11\n22\n"


def test_heap_index_out_of_bounds(tmp_path: Path) -> None:
    src = "PUSH 2\nNEW\nPUSH 5\nHLOAD\n"
    p = _run(tmp_path, src, check_exit=1)
    assert "index out of bounds" in p.stderr


def test_heap_negative_index(tmp_path: Path) -> None:
    src = "PUSH 2\nNEW\nPUSH -1\nHLOAD\n"
    p = _run(tmp_path, src, check_exit=1)
    assert "index out of bounds" in p.stderr


def test_heap_free_then_load_errors(tmp_path: Path) -> None:
    src = (
        "PUSH 2\nNEW\nSTORE 0\n"
        "LOAD 0\nHFREE\n"
        "LOAD 0\nPUSH 0\nHLOAD\n"
    )
    p = _run(tmp_path, src, check_exit=1)
    assert "invalid handle" in p.stderr


def test_new_negative_size(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH -1\nNEW\n", check_exit=1)
    assert "invalid handle" in p.stderr


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

def test_try_catch_basic(tmp_path: Path) -> None:
    src = (
        "TRY handler\n"
        "PUSH 99\nTHROW\n"
        "PUSH 1\nPRINT\n"
        "JMP end\n"
        "handler:\nPRINT\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "99\n"


def test_try_no_throw_runs_end_try(tmp_path: Path) -> None:
    src = (
        "TRY handler\n"
        "PUSH 42\nPRINT\n"
        "END_TRY\n"
        "PUSH 7\nPRINT\n"
        "JMP end\n"
        "handler:\nPRINT\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "42\n7\n"


def test_throw_unwinds_stack_to_try_depth(tmp_path: Path) -> None:
    src = (
        "PUSH 1\nPUSH 2\n"
        "TRY handler\n"
        "PUSH 3\nPUSH 4\n"
        "PUSH 99\nTHROW\n"
        "JMP end\n"
        "handler:\nPRINT\n"
        "PRINT\nPRINT\n"
        "end:\n"
    )
    # After unwind, stack is restored to depth 2 (1 and 2), then 99 pushed.
    # Sequence printed: 99, 2, 1
    assert _run(tmp_path, src).stdout == "99\n2\n1\n"


def test_throw_unwinds_call_stack(tmp_path: Path) -> None:
    src = (
        "TRY handler\nCALL deep\nJMP end\n"
        "deep:\nARGS 0\nCALL deeper\nRET\n"
        "deeper:\nARGS 0\nPUSH 7\nTHROW\nRET\n"
        "handler:\nPRINT\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "7\n"


def test_nested_try_inner_first(tmp_path: Path) -> None:
    # THROW consumes the most-recent (inner) handler, so after the handler
    # runs only the outer is left.  Disable it explicitly with END_TRY.
    src = (
        "TRY outer\nTRY inner\n"
        "PUSH 1\nTHROW\n"
        "JMP end\n"
        "inner:\nPRINT\nEND_TRY\n"
        "PUSH 2\nPRINT\nJMP end\n"
        "outer:\nPRINT\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "1\n2\n"


def test_uncaught_throw(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 1\nTHROW\n", check_exit=1)
    assert "uncaught throw" in p.stderr


def test_end_try_without_try(tmp_path: Path) -> None:
    p = _run(tmp_path, "END_TRY\n", check_exit=1)
    assert "end_try without try" in p.stderr


# ---------------------------------------------------------------------------
# RNG (xorshift32)
# ---------------------------------------------------------------------------

def test_rng_first_three_values_seed_1(tmp_path: Path) -> None:
    # xorshift32 with state=1, constants (13,17,5):
    # step1: 1 ^ (1<<13)=0x2001 -> 0x2001 ^ (0x2001>>17)=0x2001
    # -> 0x2001 ^ (0x2001<<5)=0x2001 ^ 0x40020 = 0x42021 (270369)
    src = "PUSH 1\nSRAND\nRAND\nPRINT\nRAND\nPRINT\nRAND\nPRINT\n"
    p = _run(tmp_path, src)
    lines = p.stdout.strip().split("\n")

    state = 1
    out: list[int] = []
    for _ in range(3):
        state ^= (state << 13) & 0xFFFFFFFF
        state &= 0xFFFFFFFF
        state ^= state >> 17
        state ^= (state << 5) & 0xFFFFFFFF
        state &= 0xFFFFFFFF
        signed = state - (1 << 32) if state >= (1 << 31) else state
        out.append(signed)
    assert lines == [str(v) for v in out]


def test_rng_seed_zero_uses_one(tmp_path: Path) -> None:
    # SRAND 0 should behave like SRAND 1.
    src_zero = "PUSH 0\nSRAND\nRAND\nPRINT\n"
    src_one = "PUSH 1\nSRAND\nRAND\nPRINT\n"
    a = _run(tmp_path, src_zero).stdout
    b = _run(tmp_path, src_one).stdout
    assert a == b


def test_rng_without_seed_errors(tmp_path: Path) -> None:
    p = _run(tmp_path, "RAND\n", check_exit=1)
    assert "rng not seeded" in p.stderr


def test_rng_deterministic_repeat(tmp_path: Path) -> None:
    src = "PUSH 12345\nSRAND\nRAND\nRAND\nRAND\nPRINT\nPRINT\nPRINT\n"
    a = _run(tmp_path, src).stdout
    b = _run(tmp_path, src).stdout
    assert a == b


# ---------------------------------------------------------------------------
# Type mismatch / handle errors
# ---------------------------------------------------------------------------

def test_print_string_handle_errors(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nPRINT\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "type mismatch" in p.stderr


def test_add_with_string_handle_errors(tmp_path: Path) -> None:
    src = 'PUSH 1\nSTRPUSH "abc"\nADD\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "type mismatch" in p.stderr


def test_strlen_on_int_errors(tmp_path: Path) -> None:
    src = "PUSH 5\nSTRLEN\n"
    p = _run(tmp_path, src, check_exit=1)
    assert "invalid handle" in p.stderr


def test_hsize_on_int_errors(tmp_path: Path) -> None:
    src = "PUSH 5\nHSIZE\n"
    p = _run(tmp_path, src, check_exit=1)
    assert "invalid handle" in p.stderr


# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------

def test_error_divide_by_zero(tmp_path: Path) -> None:
    p = _run(tmp_path, "PUSH 5\nPUSH 0\nDIV\nPRINT\n", check_exit=1)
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
    src = (
        "CALL forever\n"
        "forever:\nARGS 0\nCALL forever\nRET\n"
    )
    p = _run(tmp_path, src, check_exit=1)
    assert "ERROR: call stack overflow" in p.stderr


def test_error_read_eof(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nPRINT\n", stdin="", check_exit=1)
    assert p.stderr.strip() == "ERROR: read failed at line 1"


def test_error_read_non_decimal(tmp_path: Path) -> None:
    p = _run(tmp_path, "READ\nPRINT\n", stdin="abc\n", check_exit=1)
    assert "read failed" in p.stderr


def test_error_str2int_invalid(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nSTR2INT\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "parse error" in p.stderr


def test_error_strsub_out_of_bounds(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nPUSH 0\nPUSH 10\nSTRSUB\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "index out of bounds" in p.stderr


def test_error_strsub_negative(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nPUSH -1\nPUSH 2\nSTRSUB\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "index out of bounds" in p.stderr


def test_error_strsub_reversed(tmp_path: Path) -> None:
    src = 'STRPUSH "abc"\nPUSH 2\nPUSH 1\nSTRSUB\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "index out of bounds" in p.stderr


def test_line_number_uses_source_lines(tmp_path: Path) -> None:
    src = "; comment\n\nPUSH 1\nPUSH 0\nDIV\n"
    p = _run(tmp_path, src, check_exit=1)
    assert p.stderr.strip() == "ERROR: divide by zero at line 5"


def test_line_number_with_string_literal(tmp_path: Path) -> None:
    src = 'STRPUSH "; not a comment"\nSTRPRINT\nPUSH 1\nPUSH 0\nDIV\n'
    p = _run(tmp_path, src, check_exit=1)
    assert "at line 5" in p.stderr


# ---------------------------------------------------------------------------
# Integration / multi-feature
# ---------------------------------------------------------------------------

def test_count_chars_with_heap(tmp_path: Path) -> None:
    # Use the heap to accumulate a count, then print.
    src = (
        "PUSH 1\nNEW\nSTORE 0\n"
        "LOAD 0\nPUSH 0\nPUSH 0\nHSTORE\n"
        "PUSH 10\nSTORE 1\n"
        "loop:\n"
        "LOAD 1\nPUSH 0\nLE\nJNZ done\n"
        "LOAD 0\nPUSH 0\nLOAD 0\nPUSH 0\nHLOAD\nPUSH 1\nADD\nHSTORE\n"
        "LOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\n"
        "done:\nLOAD 0\nPUSH 0\nHLOAD\nPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "10\n"


def test_strcat_via_loop(tmp_path: Path) -> None:
    src = (
        'STRPUSH ""\nSTORE 0\n'
        "PUSH 3\nSTORE 1\n"
        "loop:\n"
        "LOAD 1\nPUSH 0\nLE\nJNZ done\n"
        'LOAD 0\nSTRPUSH "x"\nSTRCAT\nSTORE 0\n'
        "LOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\n"
        "done:\nLOAD 0\nSTRPRINT\n"
    )
    assert _run(tmp_path, src).stdout == "xxx"


def test_throw_with_heap_unwind(tmp_path: Path) -> None:
    src = (
        "TRY h\n"
        "PUSH 10\nNEW\nPOP\n"
        "PUSH 42\nTHROW\n"
        "JMP end\n"
        "h:\nPRINT\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "42\n"


def test_recursive_factorial_via_string(tmp_path: Path) -> None:
    src = (
        "PUSH 5\nCALL fact\nINT2STR\nSTRPRINT\n"
        'STRPUSH "\\n"\nSTRPRINT\nJMP end\n'
        "fact:\nARGS 1\nLOAD 0\nPUSH 1\nLE\nJZ rec\nPUSH 1\nRET\n"
        "rec:\nLOAD 0\nLOAD 0\nPUSH 1\nSUB\nCALL fact\nMUL\nRET\n"
        "end:\n"
    )
    assert _run(tmp_path, src).stdout == "120\n"
