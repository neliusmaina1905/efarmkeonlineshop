"""Pytest suite for the `pbpack` CLI (PlutoPack v1) built by the agent."""

from __future__ import annotations

import hashlib
import hmac
import os
import shutil
import struct
import subprocess
import zlib
from pathlib import Path

import pytest

BIN = os.environ.get("PBPACK_BIN", "/usr/local/bin/pbpack")

MAGIC = b"PLUTOPK"
VERSION = 0x01
TRAILER_TAG = b"PLE1"
PBKDF2_SALT = b"plutopack-v1-salt"
PBKDF2_ITERS = 100_000
DKLEN = 32
DEFAULT_KEY = "plutopack-default-key"


def _derived_key(key_str: str) -> bytes:
    return hashlib.pbkdf2_hmac(
        "sha256", key_str.encode("utf-8"), PBKDF2_SALT, PBKDF2_ITERS, dklen=DKLEN
    )


def _leb128_decode(buf: bytes, pos: int) -> tuple[int, int]:
    n = 0
    shift = 0
    while True:
        b = buf[pos]
        pos += 1
        n |= (b & 0x7F) << shift
        if not (b & 0x80):
            return n, pos
        shift += 7


def _parse(buf: bytes) -> dict:
    """Independent parser used only by the tests, mirroring the spec."""
    assert buf[-4:] == TRAILER_TAG, "missing trailer tag"
    trailer_offset = int.from_bytes(buf[-44:-36], "big")
    assert trailer_offset + 44 == len(buf), "trailer offset mismatch"
    assert buf[:7] == MAGIC, "bad magic"
    assert buf[7] == VERSION, "bad version"
    entry_count = int.from_bytes(buf[8:12], "big")
    pos = 12
    entries = []
    for _ in range(entry_count):
        name_len, pos = _leb128_decode(buf, pos)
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
            "mode": mode,
            "raw_size": raw_size,
            "stored_size": stored_size,
            "method": method,
            "crc": crc,
            "offset": offset,
        })
    return {"entry_count": entry_count, "entries": entries, "trailer_offset": trailer_offset}


def _stored_bytes(buf: bytes, entry: dict) -> bytes:
    return buf[entry["offset"]:entry["offset"] + entry["stored_size"]]


def _patch_archive(buf: bytes, body_mutator, key: str = DEFAULT_KEY) -> bytes:
    """Apply a mutation to the body+trailer-offset region and re-sign with HMAC."""
    body = bytearray(buf[:-36])
    body_mutator(body)
    new_buf = bytearray(buf)
    new_buf[: len(body)] = body
    derived = _derived_key(key)
    mac = hmac.new(derived, bytes(body), hashlib.sha256).digest()
    new_buf[-36:-4] = mac
    return bytes(new_buf)


def _run(*args: str, env: dict | None = None, check: bool = True) -> subprocess.CompletedProcess:
    assert os.path.isfile(BIN), (
        f"pbpack binary not found at {BIN}; the agent has not built it yet"
    )
    proc = subprocess.run(
        [BIN, *args],
        capture_output=True,
        text=True,
        timeout=120,
        env={**os.environ, **(env or {})} if env else None,
    )
    if check:
        assert proc.returncode == 0, (
            f"pbpack {' '.join(args)} exited with {proc.returncode}\n"
            f"stdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
        )
    return proc


@pytest.fixture
def src_dir(tmp_path: Path) -> Path:
    """Standard fixture directory with deliberately tricky content for sort
    order, mode preservation, and method selection."""
    root = tmp_path / "src"
    root.mkdir()

    (root / "B-upper.txt").write_text("hello\n")
    (root / "a-lower.txt").write_text("world\n")
    (root / "c-third.txt").write_bytes(b"\xAA" * 256)
    (root / "compressible.bin").write_bytes(b"ABCD" * 200)
    (root / "incompressible.bin").write_bytes(bytes(range(32)))
    (root / "tiny.bin").write_bytes(b"xy")
    (root / "empty.txt").write_bytes(b"")

    sub = root / "sub"
    sub.mkdir()
    (sub / "deep.txt").write_text("nested file\n")
    (sub / "binary.bin").write_bytes(b"\x00" * 128)

    os.chmod(root / "B-upper.txt", 0o644)
    os.chmod(root / "a-lower.txt", 0o600)
    os.chmod(root / "c-third.txt", 0o755)
    os.chmod(root / "compressible.bin", 0o644)
    os.chmod(root / "incompressible.bin", 0o644)
    os.chmod(root / "tiny.bin", 0o644)
    os.chmod(root / "empty.txt", 0o644)
    os.chmod(sub / "deep.txt", 0o644)
    os.chmod(sub / "binary.bin", 0o600)
    return root


@pytest.fixture
def archive_bytes(src_dir: Path, tmp_path: Path) -> bytes:
    archive = tmp_path / "out.pba"
    proc = _run("pack", str(src_dir), str(archive))
    assert "packed 9 entries" in proc.stdout
    return archive.read_bytes()


@pytest.fixture
def parsed(archive_bytes: bytes) -> dict:
    return _parse(archive_bytes)


def test_binary_is_executable() -> None:
    assert os.path.isfile(BIN)
    assert os.access(BIN, os.X_OK)


def test_help_mentions_program_name() -> None:
    proc = subprocess.run([BIN, "--help"], capture_output=True, text=True, timeout=15)
    assert proc.returncode == 0
    text = (proc.stdout + proc.stderr).lower()
    assert "pbpack" in text
    assert "usage" in text


def test_header_layout(archive_bytes: bytes, parsed: dict) -> None:
    assert archive_bytes[:7] == MAGIC
    assert archive_bytes[7] == VERSION
    assert int.from_bytes(archive_bytes[8:12], "big") == 9
    assert parsed["entry_count"] == 9


def test_trailer_layout(archive_bytes: bytes, parsed: dict) -> None:
    assert archive_bytes[-4:] == TRAILER_TAG
    trailer_offset = int.from_bytes(archive_bytes[-44:-36], "big")
    assert parsed["trailer_offset"] == trailer_offset
    assert trailer_offset + 44 == len(archive_bytes)


def test_hmac_signed_with_default_key(archive_bytes: bytes) -> None:
    derived = _derived_key(DEFAULT_KEY)
    expected = hmac.new(derived, archive_bytes[:-36], hashlib.sha256).digest()
    assert archive_bytes[-36:-4] == expected


def test_pack_is_deterministic(src_dir: Path, tmp_path: Path) -> None:
    a = tmp_path / "a.pba"
    b = tmp_path / "b.pba"
    _run("pack", str(src_dir), str(a))
    _run("pack", str(src_dir), str(b))
    assert a.read_bytes() == b.read_bytes()


def test_entries_sorted_by_utf8_bytes(parsed: dict) -> None:
    names = [e["name"] for e in parsed["entries"]]
    assert names == sorted(names, key=lambda s: s.encode("utf-8"))
    # Important: 'B-upper.txt' (0x42) sorts before 'a-lower.txt' (0x61).
    assert names.index("B-upper.txt") < names.index("a-lower.txt")
    # Subdirectory entries appear by full forward-slash path.
    assert "sub/binary.bin" in names
    assert "sub/deep.txt" in names


def test_entry_offsets_are_in_order(parsed: dict) -> None:
    offsets = [e["offset"] for e in parsed["entries"]]
    sizes = [e["stored_size"] for e in parsed["entries"]]
    for i in range(1, len(offsets)):
        assert offsets[i] == offsets[i - 1] + sizes[i - 1]


def test_method_rle1_for_uniform_file(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "c-third.txt")
    assert e["method"] == 2
    assert e["raw_size"] == 256
    assert e["stored_size"] == 1
    assert _stored_bytes(archive_bytes, e) == b"\xAA"


def test_method_rle1_for_zero_filled(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "sub/binary.bin")
    assert e["method"] == 2
    assert e["stored_size"] == 1
    assert _stored_bytes(archive_bytes, e) == b"\x00"


def test_method_zlib9_for_compressible(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "compressible.bin")
    assert e["method"] == 1
    assert e["raw_size"] == 800
    stored = _stored_bytes(archive_bytes, e)
    assert stored == zlib.compress(b"ABCD" * 200, 9)
    assert len(stored) < int(800 * 0.9)


def test_method_raw_for_incompressible(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "incompressible.bin")
    assert e["method"] == 0
    assert e["raw_size"] == 32
    assert e["stored_size"] == 32


def test_method_raw_for_tiny(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "tiny.bin")
    assert e["method"] == 0
    assert e["raw_size"] == 2
    assert e["stored_size"] == 2
    assert _stored_bytes(archive_bytes, e) == b"xy"


def test_empty_file(archive_bytes: bytes, parsed: dict) -> None:
    e = next(x for x in parsed["entries"] if x["name"] == "empty.txt")
    assert e["method"] == 0
    assert e["raw_size"] == 0
    assert e["stored_size"] == 0
    assert e["crc"] == 0


def test_crc32_correct_for_each_entry(src_dir: Path, archive_bytes: bytes, parsed: dict) -> None:
    name_to_path = {
        "B-upper.txt": src_dir / "B-upper.txt",
        "a-lower.txt": src_dir / "a-lower.txt",
        "c-third.txt": src_dir / "c-third.txt",
        "compressible.bin": src_dir / "compressible.bin",
        "incompressible.bin": src_dir / "incompressible.bin",
        "tiny.bin": src_dir / "tiny.bin",
        "empty.txt": src_dir / "empty.txt",
        "sub/deep.txt": src_dir / "sub" / "deep.txt",
        "sub/binary.bin": src_dir / "sub" / "binary.bin",
    }
    for e in parsed["entries"]:
        raw = name_to_path[e["name"]].read_bytes()
        assert e["crc"] == (zlib.crc32(raw) & 0xFFFFFFFF), e["name"]


def test_modes_preserved_in_header(parsed: dict) -> None:
    by_name = {e["name"]: e for e in parsed["entries"]}
    assert by_name["a-lower.txt"]["mode"] == 0o600
    assert by_name["B-upper.txt"]["mode"] == 0o644
    assert by_name["c-third.txt"]["mode"] == 0o755
    assert by_name["sub/binary.bin"]["mode"] == 0o600


def test_unpack_round_trip(src_dir: Path, tmp_path: Path) -> None:
    archive = tmp_path / "rt.pba"
    out = tmp_path / "out"
    _run("pack", str(src_dir), str(archive))
    proc = _run("unpack", str(archive), str(out))
    assert "unpacked 9 entries" in proc.stdout
    for rel in [
        "B-upper.txt",
        "a-lower.txt",
        "c-third.txt",
        "compressible.bin",
        "incompressible.bin",
        "tiny.bin",
        "empty.txt",
        "sub/deep.txt",
        "sub/binary.bin",
    ]:
        src_path = src_dir / rel
        out_path = out / rel
        assert out_path.exists(), rel
        assert out_path.read_bytes() == src_path.read_bytes(), rel
        assert (os.stat(out_path).st_mode & 0o7777) == (
            os.stat(src_path).st_mode & 0o7777
        ), rel


def test_list_header_and_columns(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "list.pba"
    _run("pack", str(src_dir), str(archive))
    proc = _run("list", str(archive))
    lines = proc.stdout.rstrip("\n").split("\n")
    assert lines[0] == "name\tsize\tstored\tmethod\tmode\tcrc32"
    assert len(lines) == 1 + 9
    rows = [ln.split("\t") for ln in lines[1:]]
    assert all(len(r) == 6 for r in rows)
    by_name = {r[0]: r for r in rows}
    assert by_name["B-upper.txt"][3] == "raw"
    assert by_name["c-third.txt"][3] == "rle1"
    assert by_name["compressible.bin"][3] == "zlib9"
    assert by_name["a-lower.txt"][4] == "0600"
    assert by_name["c-third.txt"][4] == "0755"
    for r in rows:
        assert len(r[5]) == 8 and r[5] == r[5].lower()
        int(r[5], 16)


def test_list_does_not_require_key(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "k.pba"
    _run("pack", "--key", "supersecret", str(src_dir), str(archive))
    proc = _run("list", str(archive))
    assert proc.stdout.startswith("name\tsize\tstored\tmethod\tmode\tcrc32\n")


def test_verify_ok(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "v.pba"
    _run("pack", str(src_dir), str(archive))
    proc = _run("verify", str(archive))
    assert proc.stdout.strip() == "OK"
    assert proc.returncode == 0


def test_verify_missing_trailer(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "trunc.pba"
    _run("pack", str(src_dir), str(archive))
    data = archive.read_bytes()
    archive.write_bytes(data[:-10])
    proc = _run("verify", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: missing trailer" in proc.stderr


def test_verify_bad_magic(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "magic.pba"
    _run("pack", str(src_dir), str(archive))
    data = bytearray(archive.read_bytes())
    data[0] = ord("X")
    archive.write_bytes(bytes(data))
    proc = _run("verify", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: bad magic" in proc.stderr


def test_verify_unsupported_version(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "ver.pba"
    _run("pack", str(src_dir), str(archive))
    data = bytearray(archive.read_bytes())
    data[7] = 0x02
    archive.write_bytes(bytes(data))
    proc = _run("verify", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: unsupported version" in proc.stderr


def test_verify_hmac_wrong_key(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "wkey.pba"
    _run("pack", "--key", "right", str(src_dir), str(archive))
    proc = _run("verify", "--key", "wrong", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: hmac mismatch" in proc.stderr


def test_verify_hmac_data_tamper(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "tamper.pba"
    _run("pack", str(src_dir), str(archive))
    data = bytearray(archive.read_bytes())
    data[-50] ^= 0x01  # flip a bit somewhere in the body
    archive.write_bytes(bytes(data))
    proc = _run("verify", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: hmac mismatch" in proc.stderr


def test_verify_crc_mismatch(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "crc.pba"
    _run("pack", str(src_dir), str(archive))
    buf = archive.read_bytes()
    parsed = _parse(buf)
    target = next(e for e in parsed["entries"] if e["name"] == "tiny.bin")

    def mutate(body: bytearray) -> None:
        # Flip the first byte of tiny.bin's stored data.
        off = target["offset"]
        body[off] ^= 0xFF

    patched = _patch_archive(buf, mutate)
    archive.write_bytes(patched)
    # HMAC must still validate (we re-signed), so verify gets to the CRC step.
    proc = _run("verify", str(archive), check=False)
    assert proc.returncode == 1
    assert "ERROR: crc mismatch: tiny.bin" in proc.stderr


def test_unpack_wrong_key_fails(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "u.pba"
    out = tmp_path / "out_wrong"
    _run("pack", "--key", "alpha", str(src_dir), str(archive))
    proc = _run("unpack", "--key", "beta", str(archive), str(out), check=False)
    assert proc.returncode == 1
    assert "ERROR: hmac mismatch" in proc.stderr
    assert not out.exists() or not any(out.rglob("*")), (
        "no files should have been extracted on hmac failure"
    )


def test_pack_uses_env_key(tmp_path: Path, src_dir: Path) -> None:
    archive = tmp_path / "env.pba"
    _run("pack", str(src_dir), str(archive), env={"PLUTOPACK_KEY": "fromenv"})
    # Default key must NOT validate
    proc1 = _run("verify", str(archive), check=False)
    assert proc1.returncode == 1
    assert "ERROR: hmac mismatch" in proc1.stderr
    # Same env key must validate
    proc2 = _run("verify", str(archive), env={"PLUTOPACK_KEY": "fromenv"})
    assert proc2.stdout.strip() == "OK"
