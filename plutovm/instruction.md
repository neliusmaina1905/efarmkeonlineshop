# plutovm

Build a small command-line tool called `plutovm` and install it
system-wide at `/usr/local/bin/plutovm` so it can be invoked as a
normal global command from any working directory.

`plutovm` is an interpreter for **PlutoVM v1**, a stack-based
virtual machine with three value classes (signed 32-bit `int`,
opaque `string` handles, and opaque `heap` handles), exception
unwinding, tail calls, and a deterministic built-in RNG.  This
task is graded on byte-for-byte stdout / stderr and exact exit
codes; every detail of the spec matters.

## Invocation

```
plutovm <program.pvm> [--arg N]...
plutovm --help
```

* `--help` must mention the program name `plutovm`.
* `--arg N` pushes the integer `N` onto the operand stack before
  execution starts; multiple `--arg` flags push left-to-right.
* On a successful run the process exits with the code dictated by
  the last `HALT` (low 8 bits) or with `0` on fall-through.
* Every error message is written to **stderr** in the form
  `ERROR: <reason> at line <N>` (one newline) where `N` is the
  source's 1-based line number, and the process exits with
  status `1`.

## Source format

A PlutoVM program is plain text.  Each non-blank, non-comment
line is either a label or an instruction.

* Comments start with `;` and run to end of line, **except** that
  a `;` inside a string literal does not start a comment.  String
  literals use double quotes and support the standard `\n`, `\t`,
  `\r`, `\0`, `\\`, `\"`, and `\xHH` escapes.
* Blank lines are ignored.
* Leading / trailing whitespace on a line is ignored.
* Labels: `^[a-z_][a-z0-9_]*:$`.  A label is its own line; the
  same name twice is a parse error
  (`ERROR: duplicate label: <name> at line <N>`).
* Instructions: `OPCODE` or `OPCODE <operand>`.  Opcodes are
  case-sensitive UPPERCASE.

## Values and types

Every operand-stack slot holds exactly one of three **value
classes**:

* `int` — a 32-bit signed integer in `[-2^31, 2^31-1]`.
* `string` — an opaque handle into the global string pool.
* `heap` — an opaque handle into the heap pool.

String and heap handles are distinguished from integers at the
language level; they are not themselves integers and any
arithmetic / bitwise / shift / compare / `PRINT*` / `NEG` /
`NOT_BIT` / `NOT` op given a handle errors with
`ERROR: type mismatch at line <N>`.  Conversely, the typed
handle ops (`STRLEN`, `HSIZE`, etc.) given an integer error with
`ERROR: invalid handle at line <N>`.

`STORE` and `LOAD` accept any value class; locals are untyped
slots.  `POP`, `DUP`, `SWAP`, `OVER`, `ROT` are also untyped.
`EQ` and `NE` are integer-only; comparing handles must be done
via the dedicated typed ops (e.g. `STRCMP`).

## 32-bit signed semantics

Every value produced by an integer op must be normalised back into
`[-2^31, 2^31-1]` using two's-complement wrap:

* `INT_MAX + 1 == INT_MIN`
* `NEG INT_MIN == INT_MIN`
* `MUL` overflows silently.

## Stack ops

| Opcode    | Effect                                              |
|-----------|------------------------------------------------------|
| `PUSH n`  | push the signed-decimal literal `n`                  |
| `POP`     | discard the top value                                |
| `DUP`     | duplicate the top value                              |
| `SWAP`    | exchange the top two values                          |
| `OVER`    | push a copy of the second-from-top                   |
| `ROT`     | rotate the top three: `a b c -> b c a`               |

## Arithmetic (`int`-only inputs)

`a` is second-from-top, `b` is the top.

| Opcode | Result                                                |
|--------|--------------------------------------------------------|
| `ADD`  | `s32(a + b)`                                          |
| `SUB`  | `s32(a - b)`                                          |
| `MUL`  | `s32(a * b)`                                          |
| `DIV`  | `a / b` rounded **toward zero**; `b == 0` errors      |
| `MOD`  | remainder with sign of dividend; `b == 0` errors      |
| `NEG`  | `s32(-a)`                                             |

`DIV` and `MOD` must not match Python's `//` and `%` for negative
operands.  E.g. `-7 DIV 2 == -3`, `-7 MOD 2 == -1`, `7 DIV -2 == -3`,
`7 MOD -2 == 1`.

## Bitwise (`int`-only inputs)

| Opcode    | Result                                          |
|-----------|-------------------------------------------------|
| `AND`     | bitwise 32-bit `a & b`                          |
| `OR`      | bitwise 32-bit `a | b`                          |
| `XOR`     | bitwise 32-bit `a ^ b`                          |
| `NOT_BIT` | `s32(~a)` over the 32-bit unsigned form          |

## Shifts (`int`-only inputs)

The shift count uses only the low 5 bits of `b`.  `SHL` shifts in
zeros; `SHR` is an arithmetic right shift; `USHR` is a logical
right shift.

| Opcode | Result                                                |
|--------|--------------------------------------------------------|
| `SHL`  | `s32(a << (b & 0x1F))`                                |
| `SHR`  | `s32(a >> (b & 0x1F))` (arithmetic; sign-extending)    |
| `USHR` | `s32(u32(a) >> (b & 0x1F))` (logical; zero-extending)  |

## Comparisons (`int`-only inputs)

Push `1` for true and `0` for false.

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

## Logical (`int`-only input)

| Opcode | Effect                                             |
|--------|----------------------------------------------------|
| `NOT`  | pop `a`, push `1` if `a == 0` else `0`             |

## Control flow

| Opcode      | Effect                                                  |
|-------------|---------------------------------------------------------|
| `JMP L`     | unconditional jump to label `L`                         |
| `JZ L`      | pop `int` `v`, jump to `L` if `v == 0`                  |
| `JNZ L`     | pop `int` `v`, jump to `L` if `v != 0`                  |
| `CALL L`    | invoke the function starting at label `L`               |
| `TCALL L`   | tail call: like `CALL` but reuses the current frame      |
| `RET`       | return from the current function                        |

If a jump target label is undefined: `ERROR: unknown label: <L>`.

## Functions, frames, locals

Each call has its own **frame** with up to `256` **locals**
(indexed `0..255`).  The initial frame is unnamed and has no
arguments.

`ARGS n` declares that the function entered through the current
label takes `n` arguments (`0 <= n <= 256`).  It is meaningful
only as the very first executable instruction reached after the
label that is the target of `CALL` / `TCALL`.

`CALL L` pops `k` values where `k` is the `ARGS` of the target
(or `0` if the target's first instruction is not `ARGS`), creates
a new frame, and stores those values in `locals[0..k-1]` such that
**`locals[i]` is the `i`-th value pushed by the caller**.  In
other words, the deepest argument (the one popped *last*) ends up
in `locals[0]`.

`TCALL L` performs the same argument-handling but does **not**
push a new frame; instead the current frame's locals are replaced
in place and execution jumps to `L`.  This guarantees that deep
tail recursion does not consume call-stack depth.  `TCALL` from
the initial main frame is an error.

`RET` pops one value from the operand stack (any value class),
discards the current frame, transfers control to the instruction
after the originating `CALL`, and pushes the value back onto the
operand stack.

The call-stack depth must never exceed `1000`; on overflow:
`ERROR: call stack overflow`.

## Locals

| Opcode    | Effect                                                |
|-----------|-------------------------------------------------------|
| `LOAD m`  | push `locals[m]`; previously-untouched locals are `0` |
| `STORE m` | pop a value; set `locals[m] = v`                      |

`m` must be in `[0, 255]`.  Otherwise `ERROR: invalid local index`.

## Integer I/O

| Opcode    | Effect                                                       |
|-----------|--------------------------------------------------------------|
| `PRINT`   | pop `int` `v`; write `f"{v}\n"` (signed decimal + newline)   |
| `PRINTU`  | pop `int` `v`; write `f"{u32(v)}\n"` (unsigned decimal)      |
| `PRINTC`  | pop `int` `v`; write `chr(v & 0xFF)` (no newline)            |
| `PRINTH`  | pop `int` `v`; write `f"{u32(v):08x}\n"` (8-digit lowercase) |
| `READ`    | read one line from stdin, strip whitespace, parse signed     |
|           | decimal, push as `int`; on EOF/parse failure: `read failed`  |

## String values

Strings are immutable byte sequences kept in an interned pool.
String operations operate on **`string`-class handles** only; an
`int` or `heap` handle on any string input is `type mismatch`.

| Opcode             | Effect                                                                |
|--------------------|-----------------------------------------------------------------------|
| `STRPUSH "..."`    | parse the operand as a double-quoted literal and push its handle      |
| `STRLEN`           | pop string `s`; push `len(bytes(s))` as `int`                         |
| `STRCMP`           | pop `b`, pop `a`; push `-1` / `0` / `1` by byte-wise compare          |
| `STRCAT`           | pop `b`, pop `a`; push handle of `a + b`                              |
| `STRSUB`           | pop `end`, `start`, then string `s`; push `s[start:end]`              |
| `STRPRINT`         | pop string `s`; write its UTF-8 bytes to stdout (no newline added)    |
| `STR2INT`          | pop string `s`; if it is a signed-decimal integer literal push it as  |
|                    | `int`, else `ERROR: parse error`                                      |
| `INT2STR`          | pop `int` `v`; push handle of its signed-decimal string form          |

`STRSUB` errors with `index out of bounds` if `start < 0`,
`end > len`, or `start > end`.

The string pool **interns**: two `STRPUSH "abc"` instructions
must return the **same** handle, and `STRCAT` / `INT2STR` /
`STRSUB` must look up existing handles before allocating a new
one.

String literals support escapes `\n`, `\t`, `\r`, `\0`, `\\`,
`\"`, and `\xHH` (two hex digits).  A `;` inside a string literal
does **not** start a comment.

## Heap memory

The heap is a separate pool of fixed-size cell arrays.  Cell
values are `int`-class.

| Opcode    | Effect                                                              |
|-----------|---------------------------------------------------------------------|
| `NEW`     | pop `int` `size`; allocate an array of `size` zeroed cells; push    |
|           | the new heap handle.  `size < 0` or `> 2^20`: `invalid handle`.     |
| `HLOAD`   | pop `int` `idx`; pop heap `h`; push `cells(h)[idx]` as `int`        |
| `HSTORE`  | pop `int` `value`; pop `int` `idx`; pop heap `h`;                   |
|           | set `cells(h)[idx] = value`                                         |
| `HSIZE`   | pop heap `h`; push `len(cells(h))` as `int`                         |
| `HFREE`   | pop heap `h`; release it.  Any subsequent op on the handle errors    |
|           | with `invalid handle`.                                              |

Out-of-range index: `index out of bounds`.  Use of a non-existent
heap handle: `invalid handle`.

## Exceptions

| Opcode    | Effect                                                              |
|-----------|---------------------------------------------------------------------|
| `TRY L`   | push an exception handler that targets label `L`, also recording    |
|           | the current operand-stack depth and call-stack depth.               |
| `END_TRY` | pop the most-recent handler.  Error if no handler is active.        |
| `THROW`   | pop `int` `v`.  Find the most-recent handler; unwind the call stack |
|           | back to the depth saved on entry, truncate the operand stack back   |
|           | to the depth saved on entry, push `v`, and jump to the handler's    |
|           | label.  If no handler is active: `ERROR: uncaught throw`.           |

## Built-in RNG

Implements **xorshift32** with constants `13`, `17`, `5`:

```
state ^= (state << 13) & 0xFFFFFFFF
state ^=  state >> 17
state ^= (state <<  5) & 0xFFFFFFFF
```

| Opcode  | Effect                                                              |
|---------|---------------------------------------------------------------------|
| `SRAND` | pop `int` `seed`; set state = `seed & 0xFFFFFFFF`, but if that is   |
|         | zero use `1` instead.                                               |
| `RAND`  | advance the state by one xorshift32 step and push the new state as  |
|         | a signed 32-bit value.  Error `rng not seeded` if `SRAND` has not   |
|         | been called.                                                        |

## Termination

| Opcode | Effect                                                           |
|--------|------------------------------------------------------------------|
| `HALT` | pop `int` `v`; exit with `v & 0xFF` as the exit code.            |

If execution falls off the end of the program, exit with status `0`.

## Error reporting

All errors are a single line written to **stderr** of the form

```
ERROR: <reason> at line <N>
```

(followed by one newline) and cause `plutovm` to exit with status
`1`.  The reason strings are:

| Reason text                | When                                          |
|----------------------------|-----------------------------------------------|
| `divide by zero`           | `DIV` / `MOD` with `b == 0`                   |
| `stack underflow`          | not enough operand-stack values               |
| `unknown opcode: <X>`      | non-recognised opcode `<X>`                   |
| `unknown label: <X>`       | jump/call to undefined label `<X>`            |
| `invalid operand`          | missing or malformed operand                  |
| `invalid local index`      | `LOAD/STORE/ARGS` outside `0..255`            |
| `call stack overflow`      | active frames exceed `1000`                   |
| `tcall from main`          | `TCALL` issued from the initial frame         |
| `read failed`              | `READ` on EOF or non-decimal line             |
| `type mismatch`            | type-checked op given the wrong value class   |
| `invalid handle`           | use of a non-existent/freed string/heap handle|
| `index out of bounds`      | `STRSUB` or heap index out of range           |
| `parse error`              | `STR2INT` of a non-integer string             |
| `rng not seeded`           | `RAND` before `SRAND`                         |
| `end_try without try`      | `END_TRY` with no active handler              |
| `uncaught throw`           | `THROW` with no active handler                |
| `duplicate label: <X>`     | parse-time, label declared twice              |

This is a rough draft and may be reworded.
