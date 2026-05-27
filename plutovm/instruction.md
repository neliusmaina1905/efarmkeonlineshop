# plutovm

Build a small command-line tool called `plutovm` and install it
system-wide at `/usr/local/bin/plutovm` so it can be invoked as a
normal global command from any working directory.

`plutovm` is an interpreter for **PlutoVM v1**, a stack-based
virtual machine described below.  This task is graded on byte-for-
byte stdout/stderr and on exact exit codes; every detail of the
spec matters.

## Invocation

```
plutovm <program.pvm> [--arg N]...
plutovm --help
```

* `--help` must mention the program name `plutovm` and print usage.
* `--arg N` pushes the integer `N` onto the operand stack before
  execution starts.  When the flag is given multiple times the
  values are pushed left-to-right (the first `--arg` ends up
  deepest in the stack).
* On a successful run `plutovm` exits with the code dictated by the
  `HALT` instruction (low 8 bits) or with `0` if execution falls
  off the end of the program.
* Every error message is written to **stderr** in the form
  `ERROR: <reason> at line <N>` (followed by a newline) where `N`
  is the **1-based** source line, and the process exits with
  status `1`.

## Source format

A PlutoVM program is plain text.  Each non-blank, non-comment line
is either a label or an instruction.

* Comments start with `;` and run to end of line.  Anything after
  `;` (including on the same line as code) is stripped before
  parsing.
* Blank lines are ignored.
* Leading and trailing whitespace on a line is ignored.
* Labels: `^[a-z_][a-z0-9_]*:$`.  A label is its own line; declaring
  the same label twice is a parse error
  (`ERROR: duplicate label: <name> at line <N>`).
* Instructions: `OPCODE` or `OPCODE <operand>`.  Opcodes are
  case-sensitive UPPERCASE.  Operands are either a signed decimal
  integer (e.g. `42`, `-1`) or a label name.

## Values

Every value on the operand stack is a **32-bit signed integer**
in the range `[-2^31, 2^31 - 1]`.  Every arithmetic, bitwise,
and shift operation must normalise its result back into this
range using two's-complement wrap-around.  In particular:

* `INT_MAX + 1 == INT_MIN`
* `NEG INT_MIN == INT_MIN`
* `MUL` overflows freely with wrap-around.

## Stack ops

| Opcode | Effect (top of stack on the right)                  |
|--------|------------------------------------------------------|
| `PUSH n` | `... -> ... n`                                    |
| `POP`    | `... a -> ...`                                    |
| `DUP`    | `... a -> ... a a`                                |
| `SWAP`   | `... a b -> ... b a`                              |
| `OVER`   | `... a b -> ... a b a`                            |
| `ROT`    | `... a b c -> ... b c a`                          |

## Arithmetic

`a` is the second-from-top, `b` is the top.

| Opcode | Result                                            |
|--------|---------------------------------------------------|
| `ADD`  | `s32(a + b)`                                      |
| `SUB`  | `s32(a - b)`                                      |
| `MUL`  | `s32(a * b)`                                      |
| `DIV`  | `a / b` rounded **toward zero**; `b == 0` errors  |
| `MOD`  | `a - trunc(a/b)*b` (sign of dividend); `b==0` errors |
| `NEG`  | `s32(-a)`                                         |

`DIV` and `MOD` must not match Python's `//` and `%` for negative
operands; they truncate toward zero with the remainder taking the
sign of the dividend.  For example: `-7 DIV 2 == -3`, `-7 MOD 2 == -1`,
`7 DIV -2 == -3`, `7 MOD -2 == 1`.

## Bitwise

| Opcode    | Result                                          |
|-----------|-------------------------------------------------|
| `AND`     | bitwise `a & b` over the 32-bit representation  |
| `OR`      | bitwise `a | b`                                 |
| `XOR`     | bitwise `a ^ b`                                 |
| `NOT_BIT` | bitwise complement: `~a` over 32 bits           |

## Shifts

Shift counts are taken **modulo 32**: only the low 5 bits of `b`
are used.  `SHL` shifts in zeros; `SHR` is an **arithmetic** right
shift (sign-extending); `USHR` is a **logical** right shift (zero-
extending).

| Opcode | Result                                              |
|--------|------------------------------------------------------|
| `SHL`  | `s32(a << (b & 0x1F))`                              |
| `SHR`  | `s32(a >> (b & 0x1F))` arithmetic                    |
| `USHR` | `s32(u32(a) >> (b & 0x1F))` logical                  |

## Comparisons

Each comparison pops `a` and `b` and pushes `1` for true or `0`
for false.

| Opcode  | Test                                              |
|---------|---------------------------------------------------|
| `EQ`    | `a == b`                                          |
| `NE`    | `a != b`                                          |
| `LT`    | signed `a < b`                                    |
| `GT`    | signed `a > b`                                    |
| `LE`    | signed `a <= b`                                   |
| `GE`    | signed `a >= b`                                   |
| `LT_U`  | unsigned `u32(a) < u32(b)`                        |
| `GT_U`  | unsigned `u32(a) > u32(b)`                        |

`-1 LT_U 1 == 0` because `u32(-1) == 0xFFFFFFFF`.

## Logical

| Opcode | Effect                                             |
|--------|----------------------------------------------------|
| `NOT`  | pop `a`, push `1` if `a == 0` else `0`             |

## Control flow

| Opcode      | Effect                                                  |
|-------------|---------------------------------------------------------|
| `JMP L`     | unconditional jump to label `L`                         |
| `JZ L`      | pop `v`, jump to `L` if `v == 0`                        |
| `JNZ L`     | pop `v`, jump to `L` if `v != 0`                        |
| `CALL L`    | invoke the function starting at label `L` (see below)   |
| `RET`       | return from the current function (see below)            |

If a jump target label is undefined: `ERROR: unknown label: <L>`.

## Functions, frames, and locals

Each call has its own **frame**.  A frame stores up to `256`
**locals** indexed `0..255`.  The initial frame (where execution
begins at the first instruction) has zero arguments and an empty
locals area.

`ARGS n` declares that the current function takes `n` arguments
(`0 <= n <= 256`).  It is meaningful only as the very first
executable instruction reached after a label that is the target of
a `CALL`; i.e. the implementation looks at `instrs[label]` and, if
it is `ARGS k`, that `k` is the function's argument count.

`CALL L` pops `k` values from the operand stack (where `k` is
`ARGS` of the target, or `0` if the target's first instruction is
not `ARGS`), creates a new frame, and stores those values in
`locals[0..k-1]` such that **`locals[i]` corresponds to the `i`-th
value pushed by the caller**.  In other words, the value popped
last (the deepest of the call's arguments) ends up in `locals[0]`.

`RET` pops one value (the return value) from the operand stack,
discards the current frame, transfers control to the instruction
after the originating `CALL`, and pushes the return value back onto
the operand stack.

The call-stack depth (number of active frames including the
initial one) must never exceed `1000`; on the `1001`-th nested
call, `ERROR: call stack overflow`.

## Locals

| Opcode    | Effect                                                |
|-----------|-------------------------------------------------------|
| `LOAD m`  | push `locals[m]`; locals never accessed default to `0` |
| `STORE m` | pop `v`; set `locals[m] = v`                          |

`m` must be in `[0, 255]`.  Otherwise: `ERROR: invalid local index`.

## I/O

| Opcode    | Effect                                                            |
|-----------|-------------------------------------------------------------------|
| `PRINT`   | pop `v`; write `f"{v}\n"` (signed decimal + newline) to stdout    |
| `PRINTU`  | pop `v`; write `f"{u32(v)}\n"` (unsigned decimal + newline)       |
| `PRINTC`  | pop `v`; write `chr(v & 0xFF)` to stdout (no newline)             |
| `PRINTH`  | pop `v`; write `f"{u32(v):08x}\n"` (8-digit lowercase hex)        |
| `READ`    | read one line from stdin, strip whitespace, parse signed decimal,  |
|           | push the value; on EOF or parse failure: `ERROR: read failed`     |

## Termination

| Opcode | Effect                                                           |
|--------|------------------------------------------------------------------|
| `HALT` | pop `v`; exit the process with `v & 0xFF` as exit code           |

If execution reaches one past the last instruction without
encountering `HALT`, exit with status `0`.

## Error reporting

All runtime and parse errors are written to **stderr** as a single
line of the exact form

```
ERROR: <reason> at line <N>
```

(followed by a newline) and cause `plutovm` to exit with status `1`.
The reason strings are:

| Reason text                | When                                        |
|----------------------------|---------------------------------------------|
| `divide by zero`           | `DIV` or `MOD` with `b == 0`                |
| `stack underflow`          | not enough operand-stack values             |
| `unknown opcode: <X>`      | non-recognised opcode `<X>`                 |
| `unknown label: <X>`       | `JMP/JZ/JNZ/CALL` to undefined label `<X>`  |
| `invalid operand`          | missing/non-integer operand for an opcode   |
| `invalid local index`      | `LOAD/STORE/ARGS` with index outside 0..255 |
| `call stack overflow`      | active frames exceed 1000                   |
| `read failed`              | `READ` from EOF or unparseable line         |
| `duplicate label: <X>`     | parse-time, label declared twice            |

The reason text must match byte-for-byte (case included), and the
trailing ` at line <N>` must use the source's 1-based line number.

This is a rough draft and may be reworded.
