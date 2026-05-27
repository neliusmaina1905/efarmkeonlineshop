# plutopack-archive

Build a small command-line tool called `pbpack` and install it
system-wide at `/usr/local/bin/pbpack` so it can be invoked as a
normal global command from any working directory.

`pbpack` produces, inspects, and verifies **PlutoPack v1** archives.
PlutoPack v1 is a custom, deterministic, byte-exact binary container
format with HMAC-SHA256 signing.  This task is graded on byte-for-byte
output, so every detail of the spec below matters.

## Subcommands

```
pbpack pack    [--key KEY] <input_dir>  <archive>
pbpack unpack  [--key KEY] <archive>    <output_dir>
pbpack list                <archive>
pbpack verify  [--key KEY] <archive>
```

Each subcommand and `--help` must be supported.  The top-level `--help`
output must include the program name `pbpack`.

The optional `--key KEY` flag overrides the signing key.  When it is
absent, the key is taken from the environment variable
`PLUTOPACK_KEY`; when that is also absent, the default literal string
key `plutopack-default-key` is used.

Happy-path output goes to **stdout**; every error message goes to
**stderr** and the process must exit with status `1`.  Successful
runs exit with status `0`.

## File layout

A PlutoPack v1 archive is the concatenation of three regions:

```
+-------------------+
| Header   (12 B)   |
+-------------------+
| Entry headers     |   variable, EntryCount entries, declared in
|                   |   ascending UTF-8 byte order of the entry name
+-------------------+
| Data section      |   variable, concatenation of each entry's
|                   |   stored bytes in the same order as the headers
+-------------------+
| Trailer  (44 B)   |
+-------------------+
```

### Header (12 bytes)

| Offset | Size | Field      | Value                       |
|-------:|-----:|------------|-----------------------------|
|     0  |   7  | Magic      | ASCII `PLUTOPK`             |
|     7  |   1  | Version    | `0x01`                      |
|     8  |   4  | EntryCount | uint32 big-endian           |

### Entry header (variable size)

In order:

| Field      | Encoding                                          |
|------------|---------------------------------------------------|
| NameLen    | LEB128 unsigned                                   |
| Name       | NameLen bytes, UTF-8, forward-slash separators    |
| Mode       | uint16 big-endian, low 12 bits used (POSIX perms) |
| RawSize    | LEB128 unsigned                                   |
| StoredSize | LEB128 unsigned                                   |
| Method     | 1 byte: 0 = raw, 1 = zlib9, 2 = rle1              |
| CRC32      | uint32 big-endian, `zlib.crc32` of the raw bytes  |
| Offset     | uint64 big-endian, absolute byte offset in the    |
|            | archive of this entry's stored bytes              |

### Data section

For each entry, in the same order as the headers, the entry's
`StoredSize` bytes appear at `Offset`.  There is no padding between
entries and no padding before or after the data section.

### Trailer (44 bytes)

| Offset (relative)         | Size | Field          |
|---------------------------|-----:|----------------|
| 0                         |   8  | TrailerOffset  |
| 8                         |  32  | HMAC           |
| 40                        |   4  | TrailerTag     |

* `TrailerOffset` is the **absolute** byte offset in the archive at
  which the trailer begins (i.e. it equals the size of header +
  entry headers + data section).  It is encoded as uint64 big-endian.
* `HMAC` is HMAC-SHA256 over **all bytes of the archive from offset
  `0` through `TrailerOffset + 7` inclusive** (header + entry headers
  + data section + the 8-byte `TrailerOffset` field).  The HMAC bytes
  themselves and the `TrailerTag` are **not** covered.
* `TrailerTag` is the literal 4 ASCII bytes `PLE1`.

### Key derivation

The HMAC key is derived from the chosen key string with PBKDF2:

```
derived = pbkdf2_hmac("sha256",
                      password = key_str.encode("utf-8"),
                      salt     = b"plutopack-v1-salt",
                      iterations = 100000,
                      dklen    = 32)
```

## Compression methods

For each file collected during `pack`, choose the compression method
in the following **strict** order; the first matching rule wins:

1. If `RawSize > 0` and every byte of the raw content is identical,
   use **method `2` (rle1)** with `Stored = bytes([raw[0]])` so
   `StoredSize == 1`.
2. Otherwise, if `RawSize > 32` and
   `len(zlib.compress(raw, 9)) < int(RawSize * 0.9)`,
   use **method `1` (zlib9)** with
   `Stored = zlib.compress(raw, 9)`.
3. Otherwise use **method `0` (raw)** with `Stored = raw` and
   `StoredSize == RawSize`.

The boundary in rule 2 is **strictly less than** `int(RawSize * 0.9)`
(use `int(...)`, i.e. truncation toward zero, not rounding).

`unpack` reverses each method to obtain `raw`, then verifies that
`zlib.crc32(raw) & 0xFFFFFFFF` equals the stored CRC32.

## Sub-command behaviour

### `pack`

* Walks `input_dir` recursively (do not follow symlinks).
* Includes only regular files.  Skips directories, symlinks,
  sockets, FIFOs, etc.
* Each entry's `Name` is the file path **relative** to `input_dir`,
  using `/` as separator regardless of the host OS.
* Entries are stored sorted by the **UTF-8 byte sequence** of `Name`
  ascending.  This is byte-wise, **not** case-insensitive.
* Mode is `os.lstat(path).st_mode & 0o7777`.
* Writes the deterministic archive bytes to `<archive>`.
* On success prints exactly:
  ```
  packed N entries to <archive>
  ```
  where `N` is the number of entries and `<archive>` is the path the
  user passed.

### `unpack`

* Reads `<archive>`, runs every check listed in **Verification order**
  below.
* Then for each entry, decodes the method to obtain `raw`, verifies
  CRC32, creates any necessary parent directories under `<output_dir>`,
  writes the file, and `chmod`s it to the stored mode.
* Refuses any entry whose resolved path escapes `<output_dir>` with
  the error `ERROR: unsafe path: <name>`.
* On success prints exactly:
  ```
  unpacked N entries to <output_dir>
  ```

### `list`

* Reads the archive, runs the **Verification order** checks **except
  HMAC** (so `list` works without the key).
* Prints a TSV report.  The first line is the literal header:
  ```
  name<TAB>size<TAB>stored<TAB>method<TAB>mode<TAB>crc32
  ```
* One line per entry, in declaration (UTF-8 sort) order, with these
  columns:
  * `name` – the entry name as stored.
  * `size` – decimal `RawSize`.
  * `stored` – decimal `StoredSize`.
  * `method` – the string `raw`, `zlib9`, or `rle1`.
  * `mode` – four-digit zero-padded octal of the low 12 bits, e.g.
    `0755`, `0644`, `0600`.  No leading `0o` and no extra digits.
  * `crc32` – exactly 8 lowercase hex digits, zero-padded.

### `verify`

* Runs every check including HMAC and per-entry CRC32.
* On success prints `OK` (and a trailing newline) to stdout and exits
  with status `0`.
* On any failure, writes the corresponding error to stderr and exits
  with status `1`.

## Verification order

When reading an archive, perform these checks in this exact order and
stop at the first failure with the listed error message on stderr:

1. **Trailer present.** If the file is shorter than `12 + 44` bytes,
   or its last 4 bytes are not `PLE1`, or `len(buf)` is not equal to
   `TrailerOffset + 44`:
   ```
   ERROR: missing trailer
   ```
2. **Magic.** If `buf[0:7]` is not `PLUTOPK`:
   ```
   ERROR: bad magic
   ```
3. **Version.** If `buf[7]` is not `0x01`:
   ```
   ERROR: unsupported version
   ```
4. **HMAC** (skipped by `list`).  Recompute HMAC-SHA256 of
   `buf[:-36]` with the derived key and compare to `buf[-36:-4]` using
   constant-time comparison.  On mismatch:
   ```
   ERROR: hmac mismatch
   ```
5. **Entry CRC32** (only `unpack` and `verify`).  After decoding each
   entry's method, compare `zlib.crc32(raw) & 0xFFFFFFFF` to the
   stored CRC32.  On mismatch:
   ```
   ERROR: crc mismatch: <name>
   ```

All error strings must match these byte-for-byte (case included).

## Notes

* The full archive must be byte-exactly reproducible: packing the
  same input directory twice with the same key must yield identical
  bytes.  Do not include timestamps, randomness, working-directory
  paths, or any other non-deterministic data in the archive.
* LEB128 unsigned uses 7 data bits per byte with the high bit set on
  every byte except the last.  Encode `0` as the single byte `0x00`.
* The archive must support empty files (`RawSize == 0`, method `0`,
  `StoredSize == 0`, `CRC32 == 0`).

This is a rough draft and may be reworded.
