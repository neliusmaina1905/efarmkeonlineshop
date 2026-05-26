"""Pytest suite for the `logstats` CLI built by the agent."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

LOGSTATS_BIN = os.environ.get("LOGSTATS_BIN", "/usr/local/bin/logstats")


SAMPLE_LOG = """\
10.0.0.1 - - [10/Oct/2023:13:55:36 +0000] "GET /index.html HTTP/1.1" 200 512 "-" "curl/8.0"
10.0.0.1 - - [10/Oct/2023:13:55:37 +0000] "GET /index.html HTTP/1.1" 200 512 "-" "curl/8.0"
10.0.0.2 - - [10/Oct/2023:13:55:38 +0000] "GET /about HTTP/1.1" 200 256 "-" "curl/8.0"
10.0.0.2 - - [10/Oct/2023:13:55:39 +0000] "POST /api/login HTTP/1.1" 401 64 "-" "curl/8.0"
10.0.0.3 - - [10/Oct/2023:13:55:40 +0000] "GET /missing HTTP/1.1" 404 128 "-" "curl/8.0"
10.0.0.3 - - [10/Oct/2023:13:55:41 +0000] "GET /redir HTTP/1.1" 301 0 "-" "curl/8.0"
10.0.0.4 - - [10/Oct/2023:13:55:42 +0000] "GET /boom HTTP/1.1" 500 - "-" "curl/8.0"
10.0.0.4 - - [10/Oct/2023:13:55:43 +0000] "GET /index.html HTTP/1.1" 200 512 "-" "curl/8.0"
10.0.0.5 - - [10/Oct/2023:13:55:44 +0000] "DELETE /api/item/7 HTTP/1.1" 204 0 "-" "curl/8.0"
this is not a valid log line at all
10.0.0.6 - - [10/Oct/2023:13:55:45 +0000] "GET /about HTTP/1.1" 200 256 "-" "curl/8.0"

   
another bogus line ::: !!!
"""


@pytest.fixture(scope="module")
def sample_log(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("logs") / "access.log"
    path.write_text(SAMPLE_LOG)
    return path


@pytest.fixture(scope="module")
def report(sample_log: Path) -> dict:
    return _run_report(sample_log)


def _run_report(logfile: Path, *extra: str) -> dict:
    assert os.path.exists(LOGSTATS_BIN), (
        f"logstats binary not found at {LOGSTATS_BIN}; the agent has not built it yet"
    )
    cmd = [LOGSTATS_BIN, str(logfile), *extra]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    assert proc.returncode == 0, (
        f"logstats exited with {proc.returncode}\nstdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
    )
    return json.loads(proc.stdout)


def test_binary_is_executable() -> None:
    assert os.path.isfile(LOGSTATS_BIN), f"missing logstats binary at {LOGSTATS_BIN}"
    assert os.access(LOGSTATS_BIN, os.X_OK), "logstats binary is not executable"


def test_help_mentions_program_name() -> None:
    assert shutil.which(LOGSTATS_BIN) or os.path.exists(LOGSTATS_BIN)
    proc = subprocess.run(
        [LOGSTATS_BIN, "--help"], capture_output=True, text=True, timeout=15
    )
    assert proc.returncode == 0
    combined = (proc.stdout + proc.stderr).lower()
    assert "logstats" in combined
    assert "usage" in combined


def test_total_requests(report: dict) -> None:
    assert report["total_requests"] == 10


def test_unique_ips(report: dict) -> None:
    assert report["unique_ips"] == 6


def test_status_classes(report: dict) -> None:
    assert report["status_classes"] == {
        "2xx": 6,
        "3xx": 1,
        "4xx": 2,
        "5xx": 1,
    }


def test_methods(report: dict) -> None:
    assert report["methods"] == {
        "GET": 8,
        "POST": 1,
        "DELETE": 1,
    }


def test_top_urls_sorted(report: dict) -> None:
    top = report["top_urls"]
    assert isinstance(top, list)
    assert len(top) <= 5
    assert top[0] == ["/index.html", 3]
    assert ["/about", 2] in top
    counts = [pair[1] for pair in top]
    assert counts == sorted(counts, reverse=True)


def test_total_bytes(report: dict) -> None:
    # 512+512+256+64+128+0+0+512+0+256 = 2240, the "-" line contributes 0.
    assert report["total_bytes"] == 2240


def test_malformed_lines(report: dict) -> None:
    assert report["malformed_lines"] == 2


def test_top_flag_truncates(sample_log: Path) -> None:
    one = _run_report(sample_log, "--top", "1")
    assert len(one["top_urls"]) == 1
    assert one["top_urls"][0] == ["/index.html", 3]

    zero = _run_report(sample_log, "--top", "0")
    assert zero["top_urls"] == []


def test_output_is_single_json_line(sample_log: Path) -> None:
    proc = subprocess.run(
        [LOGSTATS_BIN, str(sample_log)],
        capture_output=True,
        text=True,
        timeout=15,
    )
    assert proc.returncode == 0
    non_empty = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    assert len(non_empty) == 1, f"expected a single JSON line, got: {proc.stdout!r}"
    json.loads(non_empty[0])
