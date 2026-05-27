#!/usr/bin/env bash
set -euo pipefail

DEST="${PBPACK_BIN:-/usr/local/bin/pbpack}"

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "${TMP_SCRIPT}"' EXIT

cat > "${TMP_SCRIPT}" <<'PYEOF'
#!/usr/bin/env python3
"""pbpack - PlutoPack v1 deterministic file archiver.

Implements the PlutoPack v1 binary container format with HMAC-SHA256
signing (PBKDF2-derived key), multiple compression methods chosen via
strict heuristics, LEB128-encoded variable-length integers, and exact
error reporting on tampering.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import os
import stat
import sys
import zlib
from typing import Optional

_MAGIC = b"PLUTOPK"
_VERSION = 0x01
_TRAILER_TAG = b"PLE1"
_PBKDF2_SALT = b"plutopack-v1-salt"
_PBKDF2_ITERS = 100_000
_PBKDF2_DKLEN = 32
_DEFAULT_KEY = "plutopack-default-key"
_METHOD_NAMES = {0: "raw", 1: "zlib9", 2: "rle1"}
_HEADER_SIZE = 12
_TRAILER_SIZE = 8 + 32 + 4


def _die(msg: str) -> "NoReturn":
    sys.stderr.write(msg + "\n")
    sys.exit(1)


def _leb128_encode(n: int) -> bytes:
    if n < 0:
        raise ValueError("LEB128 unsigned cannot encode negative")
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def _leb128_decode(buf: bytes, pos: int) -> tuple[int, int]:
    n = 0
    shift = 0
    while True:
        if pos >= len(buf):
            raise ValueError("LEB128 truncated")
        b = buf[pos]
        pos += 1
        n |= (b & 0x7F) << shift
        if not (b & 0x80):
            return n, pos
        shift += 7
        if shift > 63:
            raise ValueError("LEB128 too large")


def _derive_key(key_str: str) -> bytes:
    return hashlib.pbkdf2_hmac(
        "sha256",
        key_str.encode("utf-8"),
        _PBKDF2_SALT,
        _PBKDF2_ITERS,
        dklen=_PBKDF2_DKLEN,
    )


def _choose_method(raw: bytes) -> tuple[int, bytes]:
    n = len(raw)
    if n > 0 and raw.count(raw[:1]) == n:
        return 2, raw[:1]
    if n > 32:
        compressed = zlib.compress(raw, 9)
        if len(compressed) < int(n * 0.9):
            return 1, compressed
    return 0, raw


def _decode_method(method: int, stored: bytes, raw_size: int, name: str) -> bytes:
    if method == 0:
        if len(stored) != raw_size:
            _die(f"ERROR: stored size mismatch: {name}")
        return stored
    if method == 1:
        try:
            out = zlib.decompress(stored)
        except zlib.error:
            _die(f"ERROR: zlib decompress failed: {name}")
        if len(out) != raw_size:
            _die(f"ERROR: stored size mismatch: {name}")
        return out
    if method == 2:
        if len(stored) != 1:
            _die(f"ERROR: stored size mismatch: {name}")
        return stored * raw_size
    _die(f"ERROR: unknown method: {name}")


def _walk_files(root: str) -> list[tuple[str, str, int]]:
    items: list[tuple[str, str, int]] = []
    root_abs = os.path.abspath(root)
    for dirpath, dirnames, filenames in os.walk(root_abs, followlinks=False):
        dirnames.sort()
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            try:
                st = os.lstat(full)
            except FileNotFoundError:
                continue
            if not stat.S_ISREG(st.st_mode):
                continue
            rel = os.path.relpath(full, root_abs).replace(os.sep, "/")
            mode = st.st_mode & 0o7777
            items.append((rel, full, mode))
    items.sort(key=lambda x: x[0].encode("utf-8"))
    return items


def _build_archive(input_dir: str, key: str) -> bytes:
    entries_meta: list[dict] = []
    for rel, full, mode in _walk_files(input_dir):
        with open(full, "rb") as fh:
            raw = fh.read()
        method, stored = _choose_method(raw)
        crc = zlib.crc32(raw) & 0xFFFFFFFF
        entries_meta.append({
            "name": rel,
            "name_bytes": rel.encode("utf-8"),
            "mode": mode,
            "raw_size": len(raw),
            "stored": stored,
            "stored_size": len(stored),
            "method": method,
            "crc": crc,
        })

    def encode_entry_header(e: dict, offset: int) -> bytes:
        out = bytearray()
        out += _leb128_encode(len(e["name_bytes"]))
        out += e["name_bytes"]
        out += e["mode"].to_bytes(2, "big")
        out += _leb128_encode(e["raw_size"])
        out += _leb128_encode(e["stored_size"])
        out += bytes([e["method"]])
        out += e["crc"].to_bytes(4, "big")
        out += offset.to_bytes(8, "big")
        return bytes(out)

    def header_size(e: dict) -> int:
        return (
            len(_leb128_encode(len(e["name_bytes"])))
            + len(e["name_bytes"])
            + 2
            + len(_leb128_encode(e["raw_size"]))
            + len(_leb128_encode(e["stored_size"]))
            + 1
            + 4
            + 8
        )

    entries_section_size = sum(header_size(e) for e in entries_meta)
    data_start = _HEADER_SIZE + entries_section_size
    cursor = data_start
    headers_blob = bytearray()
    data_blob = bytearray()
    for e in entries_meta:
        headers_blob += encode_entry_header(e, cursor)
        data_blob += e["stored"]
        cursor += e["stored_size"]

    out = bytearray()
    out += _MAGIC
    out += bytes([_VERSION])
    out += len(entries_meta).to_bytes(4, "big")
    out += headers_blob
    out += data_blob
    trailer_offset = len(out)
    out += trailer_offset.to_bytes(8, "big")
    derived = _derive_key(key)
    mac = hmac.new(derived, bytes(out), hashlib.sha256).digest()
    out += mac
    out += _TRAILER_TAG
    return bytes(out)


def _parse_archive(buf: bytes, key: Optional[str], require_key: bool) -> dict:
    if len(buf) < _HEADER_SIZE + _TRAILER_SIZE or buf[-4:] != _TRAILER_TAG:
        _die("ERROR: missing trailer")
    if buf[:7] != _MAGIC:
        _die("ERROR: bad magic")
    if buf[7] != _VERSION:
        _die("ERROR: unsupported version")
    trailer_offset = int.from_bytes(buf[-44:-36], "big")
    expected_total = trailer_offset + _TRAILER_SIZE
    if expected_total != len(buf):
        _die("ERROR: missing trailer")
    stored_mac = buf[-36:-4]
    if require_key:
        derived = _derive_key(key if key is not None else _DEFAULT_KEY)
        computed = hmac.new(derived, buf[:-36], hashlib.sha256).digest()
        if not hmac.compare_digest(stored_mac, computed):
            _die("ERROR: hmac mismatch")
    entry_count = int.from_bytes(buf[8:12], "big")
    entries: list[dict] = []
    pos = _HEADER_SIZE
    for _ in range(entry_count):
        name_len, pos = _leb128_decode(buf, pos)
        if pos + name_len + 2 > trailer_offset:
            _die("ERROR: missing trailer")
        name = buf[pos:pos + name_len].decode("utf-8")
        pos += name_len
        mode = int.from_bytes(buf[pos:pos + 2], "big")
        pos += 2
        raw_size, pos = _leb128_decode(buf, pos)
        stored_size, pos = _leb128_decode(buf, pos)
        method = buf[pos]
        pos += 1
        crc = int.from_bytes(buf[pos:pos + 4], "big")
        pos += 4
        offset = int.from_bytes(buf[pos:pos + 8], "big")
        pos += 8
        entries.append({
            "name": name,
            "mode": mode & 0o7777,
            "raw_size": raw_size,
            "stored_size": stored_size,
            "method": method,
            "crc": crc,
            "offset": offset,
        })
    return {"entry_count": entry_count, "entries": entries, "trailer_offset": trailer_offset}


def cmd_pack(args: argparse.Namespace) -> int:
    if not os.path.isdir(args.input_dir):
        _die(f"ERROR: not a directory: {args.input_dir}")
    key = args.key if args.key is not None else os.environ.get("PLUTOPACK_KEY", _DEFAULT_KEY)
    blob = _build_archive(args.input_dir, key)
    with open(args.archive, "wb") as fh:
        fh.write(blob)
    parsed = _parse_archive(blob, key=key, require_key=False)
    print(f"packed {parsed['entry_count']} entries to {args.archive}")
    return 0


def cmd_unpack(args: argparse.Namespace) -> int:
    with open(args.archive, "rb") as fh:
        buf = fh.read()
    key = args.key if args.key is not None else os.environ.get("PLUTOPACK_KEY", _DEFAULT_KEY)
    parsed = _parse_archive(buf, key=key, require_key=True)
    os.makedirs(args.output_dir, exist_ok=True)
    out_root = os.path.abspath(args.output_dir)
    for e in parsed["entries"]:
        stored = buf[e["offset"]:e["offset"] + e["stored_size"]]
        if len(stored) != e["stored_size"]:
            _die(f"ERROR: stored size mismatch: {e['name']}")
        raw = _decode_method(e["method"], stored, e["raw_size"], e["name"])
        actual_crc = zlib.crc32(raw) & 0xFFFFFFFF
        if actual_crc != e["crc"]:
            _die(f"ERROR: crc mismatch: {e['name']}")
        target = os.path.join(out_root, e["name"])
        target_abs = os.path.abspath(target)
        if not (target_abs == out_root or target_abs.startswith(out_root + os.sep)):
            _die(f"ERROR: unsafe path: {e['name']}")
        os.makedirs(os.path.dirname(target_abs), exist_ok=True)
        with open(target_abs, "wb") as out:
            out.write(raw)
        os.chmod(target_abs, e["mode"])
    print(f"unpacked {parsed['entry_count']} entries to {args.output_dir}")
    return 0


def cmd_list(args: argparse.Namespace) -> int:
    with open(args.archive, "rb") as fh:
        buf = fh.read()
    parsed = _parse_archive(buf, key=None, require_key=False)
    print("name\tsize\tstored\tmethod\tmode\tcrc32")
    for e in parsed["entries"]:
        method_name = _METHOD_NAMES.get(e["method"], f"unknown({e['method']})")
        print(
            f"{e['name']}\t{e['raw_size']}\t{e['stored_size']}\t"
            f"{method_name}\t{e['mode']:04o}\t{e['crc']:08x}"
        )
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    with open(args.archive, "rb") as fh:
        buf = fh.read()
    key = args.key if args.key is not None else os.environ.get("PLUTOPACK_KEY", _DEFAULT_KEY)
    parsed = _parse_archive(buf, key=key, require_key=True)
    for e in parsed["entries"]:
        stored = buf[e["offset"]:e["offset"] + e["stored_size"]]
        if len(stored) != e["stored_size"]:
            _die(f"ERROR: stored size mismatch: {e['name']}")
        raw = _decode_method(e["method"], stored, e["raw_size"], e["name"])
        actual_crc = zlib.crc32(raw) & 0xFFFFFFFF
        if actual_crc != e["crc"]:
            _die(f"ERROR: crc mismatch: {e['name']}")
    print("OK")
    return 0


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pbpack",
        description="PlutoPack v1 deterministic file archiver with HMAC signing.",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_pack = sub.add_parser("pack", help="create an archive from a directory")
    p_pack.add_argument("input_dir")
    p_pack.add_argument("archive")
    p_pack.add_argument("--key", default=None)
    p_pack.set_defaults(func=cmd_pack)

    p_unpack = sub.add_parser("unpack", help="extract an archive")
    p_unpack.add_argument("archive")
    p_unpack.add_argument("output_dir")
    p_unpack.add_argument("--key", default=None)
    p_unpack.set_defaults(func=cmd_unpack)

    p_list = sub.add_parser("list", help="list archive entries as TSV")
    p_list.add_argument("archive")
    p_list.set_defaults(func=cmd_list)

    p_verify = sub.add_parser("verify", help="verify archive HMAC and CRCs")
    p_verify.add_argument("archive")
    p_verify.add_argument("--key", default=None)
    p_verify.set_defaults(func=cmd_verify)

    args = parser.parse_args(argv)
    return args.func(args)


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

echo "pbpack installed at ${DEST}"
