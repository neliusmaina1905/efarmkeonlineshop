"""Pytest suite for the `trafficforensics` CLI built by the agent."""

from __future__ import annotations

import gzip
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

BIN = os.environ.get("TRAFFICFORENSICS_BIN", "/usr/local/bin/trafficforensics")


def _combined(line: str) -> str:
    return line


def _json_line(**kwargs) -> str:
    return json.dumps(kwargs, separators=(",", ":"))


COMBINED_A = [
    _combined('10.0.0.1 - - [10/Oct/2023:12:00:00 +0000] "GET /home HTTP/1.1" 200 1024 "-" "Mozilla/5.0"'),
    _combined('10.0.0.1 - - [10/Oct/2023:12:05:00 +0000] "GET /users/123 HTTP/1.1" 200 512 "https://example.com/page1" "Mozilla/5.0"'),
    _combined('10.0.0.1 - - [10/Oct/2023:12:10:00 +0000] "GET /users/456/posts HTTP/1.1" 200 2048 "-" "Mozilla/5.0"'),
    _combined('10.0.0.2 - - [10/Oct/2023:12:15:00 +0000] "POST /api/login HTTP/1.1" 401 64 "https://google.com/q" "curl/8.0"'),
    _combined('10.0.0.2 - - [10/Oct/2023:12:16:00 +0000] "POST /api/login HTTP/1.1" 200 256 "https://google.com/q" "curl/8.0"'),
    "",  # blank, must be ignored
    "this is not a valid log line at all",  # malformed
    _combined('10.0.0.3 - - [10/Oct/2023:12:20:00 +0000] "GET /home HTTP/1.1" 200 1024 "-" "Googlebot/2.1"'),
]

JSON_B = [
    _json_line(ts="2023-10-10T12:25:00Z", ip="10.0.0.1", method="GET", path="/home",
               status=200, bytes=1024, referer="-", ua="Mozilla/5.0", request_time=0.1),
    _json_line(ts="2023-10-10T13:00:00Z", ip="10.0.0.1", method="GET",
               path="/orders/abc12345def67890ab/items",
               status=200, bytes=512, referer="-", ua="Mozilla/5.0", request_time=0.25),
    _json_line(ts="2023-10-10T13:05:00Z", ip="10.0.0.1", method="GET",
               path="/orders/550e8400-e29b-41d4-a716-446655440000",
               status=200, bytes=256,
               referer="https://example.com/orders", ua="Mozilla/5.0", request_time=0.5),
    "{not valid json at all",  # malformed
    _json_line(ts="2023-10-10T13:08:00Z", ip="10.0.0.7", method="GET", path="/home",
               status=304, bytes=0, referer="-", ua="Mozilla/5.0", request_time=0.05),
]

COMBINED_C_GZ = [
    _combined('10.0.0.5 - - [10/Oct/2023:13:10:00 +0000] "GET /robots.txt HTTP/1.1" 200 100 "-" "Googlebot/2.1"'),
    _combined('10.0.0.5 - - [10/Oct/2023:13:10:05 +0000] "GET /sitemap.xml HTTP/1.1" 200 200 "-" "Googlebot/2.1"'),
    "",  # blank, must be ignored
    _combined('10.0.0.4 - - [10/Oct/2023:13:10:10 +0000] "GET /api/data HTTP/1.1" 500 0 "-" "Mozilla/5.0"'),
    _combined('10.0.0.4 - - [10/Oct/2023:13:10:15 +0000] "GET /api/data HTTP/1.1" 500 0 "-" "Mozilla/5.0"'),
    _combined('10.0.0.6 - - [10/Oct/2023:13:10:20 +0000] "GET /api/x HTTP/1.1" 502 0 "-" "Mozilla/5.0"'),
    _combined('10.0.0.6 - - [10/Oct/2023:13:10:25 +0000] "GET /api/y HTTP/1.1" 503 0 "-" "Mozilla/5.0"'),
    _combined('10.0.0.4 - - [10/Oct/2023:13:10:30 +0000] "GET /api/data HTTP/1.1" 500 0 "-" "Mozilla/5.0"'),
]

MIXED_D = [
    _json_line(ts="2023-10-10T13:15:00Z", ip="10.0.0.8", method="DELETE",
               path="/items/789", status=204, bytes=0, referer="-",
               ua="python-requests/2.28", request_time=0.02),
    _json_line(ts="2023-10-10T13:20:00Z", ip="10.0.0.9", method="GET",
               path="/home", status=200, bytes=1024, referer="-",
               ua="Mozilla/5.0", request_time=0.15),
    # Combined line uses a non-zero timezone offset so the test exercises
    # the UTC conversion: 18:50:00 +0500 == 13:50:00 UTC.
    _combined('10.0.0.1 - - [10/Oct/2023:18:50:00 +0500] "GET /home HTTP/1.1" 200 1024 "-" "Mozilla/5.0"'),
]


@pytest.fixture(scope="module")
def log_dir(tmp_path_factory: pytest.TempPathFactory) -> Path:
    root = tmp_path_factory.mktemp("logs")
    (root / "a.log").write_text("\n".join(COMBINED_A) + "\n")
    (root / "b.log").write_text("\n".join(JSON_B) + "\n")
    with gzip.open(root / "c.log.gz", "wt", encoding="utf-8") as fh:
        fh.write("\n".join(COMBINED_C_GZ) + "\n")
    sub = root / "subdir"
    sub.mkdir()
    (sub / "d.log").write_text("\n".join(MIXED_D) + "\n")
    return root


def _run(log_dir: Path, *extra: str) -> dict:
    assert os.path.isfile(BIN), (
        f"trafficforensics binary not found at {BIN}; the agent has not built it yet"
    )
    proc = subprocess.run(
        [BIN, str(log_dir), *extra],
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert proc.returncode == 0, (
        f"trafficforensics exited with {proc.returncode}\n"
        f"stdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
    )
    non_empty = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    assert len(non_empty) == 1, f"expected a single JSON line on stdout, got: {proc.stdout!r}"
    return json.loads(non_empty[0])


@pytest.fixture(scope="module")
def report(log_dir: Path) -> dict:
    return _run(log_dir)


def test_binary_is_executable() -> None:
    assert os.path.isfile(BIN), f"missing trafficforensics binary at {BIN}"
    assert os.access(BIN, os.X_OK), "trafficforensics binary is not executable"


def test_help_mentions_program_name() -> None:
    assert shutil.which(BIN) or os.path.exists(BIN)
    proc = subprocess.run([BIN, "--help"], capture_output=True, text=True, timeout=15)
    assert proc.returncode == 0
    combined = (proc.stdout + proc.stderr).lower()
    assert "trafficforensics" in combined
    assert "usage" in combined


def test_totals_and_malformed(report: dict) -> None:
    assert report["total_requests"] == 20
    assert report["malformed_lines"] == 2


def test_files_read(report: dict) -> None:
    assert report["files_read"] == 4


def test_unique_ips(report: dict) -> None:
    assert report["unique_ips"] == 9


def test_status_classes(report: dict) -> None:
    assert report["status_classes"] == {
        "2xx": 13,
        "3xx": 1,
        "4xx": 1,
        "5xx": 5,
    }


def test_methods(report: dict) -> None:
    assert report["methods"] == {"GET": 17, "POST": 2, "DELETE": 1}


def test_top_paths_normalization(report: dict) -> None:
    assert report["top_paths"] == [
        ["/home", 6],
        ["/api/data", 3],
        ["/api/login", 2],
        ["/api/x", 1],
        ["/api/y", 1],
    ]


def test_top_user_agents(report: dict) -> None:
    assert report["top_user_agents"] == [
        ["Mozilla/5.0", 14],
        ["Googlebot/2.1", 3],
        ["curl/8.0", 2],
        ["python-requests/2.28", 1],
    ]


def test_top_referrer_hosts(report: dict) -> None:
    # example.com appears in lines 2 and 10; google.com in lines 4 and 5.
    # Bare "-" referers must be excluded entirely.
    assert report["top_referrer_hosts"] == [
        ["example.com", 2],
        ["google.com", 2],
    ]


def test_traffic_by_minute(report: dict) -> None:
    expected = {
        "2023-10-10T12:00:00Z": 1,
        "2023-10-10T12:05:00Z": 1,
        "2023-10-10T12:10:00Z": 1,
        "2023-10-10T12:15:00Z": 1,
        "2023-10-10T12:16:00Z": 1,
        "2023-10-10T12:20:00Z": 1,
        "2023-10-10T12:25:00Z": 1,
        "2023-10-10T13:00:00Z": 1,
        "2023-10-10T13:05:00Z": 1,
        "2023-10-10T13:08:00Z": 1,
        "2023-10-10T13:10:00Z": 7,
        "2023-10-10T13:15:00Z": 1,
        "2023-10-10T13:20:00Z": 1,
        "2023-10-10T13:50:00Z": 1,
    }
    assert report["traffic_by_minute"] == expected
    assert sum(report["traffic_by_minute"].values()) == report["total_requests"]


def test_burst_minutes_default_threshold(report: dict) -> None:
    assert report["burst_minutes"] == ["2023-10-10T13:10:00Z"]


def test_bot_human_split(report: dict) -> None:
    assert report["bot_requests"] == 6
    assert report["human_requests"] == 14
    assert report["bot_requests"] + report["human_requests"] == report["total_requests"]


def test_sessions_default_gap(report: dict) -> None:
    sessions = report["sessions"]
    assert sessions["total"] == 11
    rps = sessions["requests_per_session"]
    assert rps["p50"] == 2
    assert rps["p95"] == 4
    assert rps["mean"] == pytest.approx(1.8182, rel=0, abs=1e-9)


def test_response_time_percentiles(report: dict) -> None:
    rt = report["response_time_seconds"]
    assert rt["p50"] == pytest.approx(0.1, rel=0, abs=1e-9)
    assert rt["p95"] == pytest.approx(0.5, rel=0, abs=1e-9)
    assert rt["p99"] == pytest.approx(0.5, rel=0, abs=1e-9)


def test_burst_threshold_flag_filters(log_dir: Path) -> None:
    rep = _run(log_dir, "--burst-threshold", "100")
    assert rep["burst_minutes"] == []


def test_session_gap_flag_changes_count(log_dir: Path) -> None:
    rep = _run(log_dir, "--session-gap-minutes", "5")
    assert rep["sessions"]["total"] == 12


def test_top_flag_truncates(log_dir: Path) -> None:
    rep = _run(log_dir, "--top", "2")
    assert rep["top_user_agents"] == [
        ["Mozilla/5.0", 14],
        ["Googlebot/2.1", 3],
    ]
    assert len(rep["top_paths"]) == 2
    assert rep["top_paths"][0] == ["/home", 6]
