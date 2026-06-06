import hashlib
import os
import re
import stat
import subprocess
from collections import Counter, defaultdict
from pathlib import Path


APP_DIR = Path("/app")
RAW_DIR = APP_DIR / "raw"
REPORT_DIR = APP_DIR / "reports"
SCRIPT = APP_DIR / "bin" / "audit_ingest.sh"

BASE_ACCESS = """\
2026-05-18T12:00:01Z 198.51.100.10 GET /health 200 128 req-001
2026-05-18T12:00:22Z 203.0.113.5 GET /api/orders 200 2048 req-002
2026-05-18T12:00:45Z 198.51.100.10 POST /api/orders 201 512 req-003
2026-05-18T12:01:02Z 192.0.2.44 GET /missing 404 64 req-004
2026-05-18T12:01:30Z 203.0.113.5 GET /api/orders/7 500 1024 req-005
2026-05-18T12:01:54Z 203.0.113.5 GET /api/orders/8 503 256 req-006
2026-05-18T12:02:05Z 198.51.100.10 GET /download 200 - req-007
2026-05-18T12:02:41Z 198.51.100.99 GET /api/orders 502 300 req-008
2026-05-18T12:03:11Z 192.0.2.44 POST /login 401 128 req-009
2026-05-18T12:03:45Z 192.0.2.44 POST /login 401 128 req-010
2026-05-18T12:03:55Z 198.51.100.99 GET /retry 504 300 req-011
2026-05-18T12:04:05Z 198.51.100.99 GET /ok 200 700 req-012
2026-05-18T12:04:30Z 203.0.113.5 GET /ok 200 100 req-013
2026-05-18T12:04:59Z 203.0.113.5 GET /bad 500 50 req-014
"""

BASE_JOBS = """\
job_id	owner	state	scheduled_epoch	finished_epoch	max_runtime_sec
ingest-101	ops	success	1779105600	1779105660	120
ingest-102	data	failed	1779105600	1779105900	240
ingest-103	ml	success	1779105900	1779106305	300
ingest-104	ops	failed	1779106200	1779106260	300
ingest-105	data	success	1779106500	1779106620	120
ingest-106	ml	success	1779106800	1779107401	600
"""

REPORT_FILES = [
    "status_summary.tsv",
    "top_clients.tsv",
    "error_minutes.txt",
    "job_audit.tsv",
]


def reset_inputs() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    (RAW_DIR / "access.log").write_text(BASE_ACCESS)
    (RAW_DIR / "jobs.tsv").write_text(BASE_JOBS)
    for name in [*REPORT_FILES, "manifest.sha256"]:
        path = REPORT_DIR / name
        if path.exists():
            path.unlink()


def run_audit(cwd: str = "/") -> None:
    subprocess.run([str(SCRIPT)], cwd=cwd, check=True)


def parse_access():
    rows = []
    for line in (RAW_DIR / "access.log").read_text().splitlines():
        if not line.strip():
            continue
        timestamp, ip, _method, _path, status, byte_count, _request_id = line.split()
        rows.append(
            {
                "timestamp": timestamp,
                "ip": ip,
                "status": int(status),
                "bytes": 0 if byte_count == "-" else int(byte_count),
            }
        )
    return rows


def parse_jobs():
    lines = [line for line in (RAW_DIR / "jobs.tsv").read_text().splitlines() if line]
    header = lines[0].split("\t")
    assert header == [
        "job_id",
        "owner",
        "state",
        "scheduled_epoch",
        "finished_epoch",
        "max_runtime_sec",
    ]
    jobs = []
    for line in lines[1:]:
        job_id, owner, state, scheduled, finished, max_runtime = line.split("\t")
        jobs.append(
            {
                "job_id": job_id,
                "owner": owner,
                "state": state,
                "scheduled": int(scheduled),
                "finished": int(finished),
                "max_runtime": int(max_runtime),
            }
        )
    return jobs


def expected_reports():
    access_rows = parse_access()

    status_counts = Counter(row["status"] for row in access_rows)
    status_bytes = defaultdict(int)
    for row in access_rows:
        status_bytes[row["status"]] += row["bytes"]

    status_summary = "status\tcount\tbytes\n"
    for status in sorted(status_counts):
        status_summary += f"{status}\t{status_counts[status]}\t{status_bytes[status]}\n"

    client_counts = Counter(row["ip"] for row in access_rows)
    top_clients = "ip\trequests\n"
    for ip, count in sorted(client_counts.items(), key=lambda item: (-item[1], item[0]))[:3]:
        top_clients += f"{ip}\t{count}\n"

    error_counts = Counter(
        f"{row['timestamp'][:16]}Z" for row in access_rows if row["status"] >= 500
    )
    error_minutes = "".join(
        f"{minute}\n" for minute, count in sorted(error_counts.items()) if count >= 2
    )

    job_audit_rows = []
    for job in parse_jobs():
        duration = job["finished"] - job["scheduled"]
        late_by = max(0, duration - job["max_runtime"])
        if job["state"] == "failed" or late_by > 0:
            job_audit_rows.append((job["job_id"], job["owner"], job["state"], late_by))

    job_audit = "job_id\towner\tstate\tlate_by_sec\n"
    for job_id, owner, state, late_by in sorted(job_audit_rows):
        job_audit += f"{job_id}\t{owner}\t{state}\t{late_by}\n"

    return {
        "status_summary.tsv": status_summary,
        "top_clients.tsv": top_clients,
        "error_minutes.txt": error_minutes,
        "job_audit.tsv": job_audit,
    }


def expected_manifest(reports):
    lines = []
    for name in REPORT_FILES:
        digest = hashlib.sha256(reports[name].encode()).hexdigest()
        lines.append(f"{digest}  {name}\n")
    return "".join(lines)


def assert_reports_match_expected() -> None:
    reports = expected_reports()
    for name, expected in reports.items():
        output_path = REPORT_DIR / name
        assert output_path.exists(), f"missing report {name}"
        assert output_path.read_text() == expected

    manifest_path = REPORT_DIR / "manifest.sha256"
    assert manifest_path.exists(), "missing manifest.sha256"
    assert manifest_path.read_text() == expected_manifest(reports)


def test_script_contract_and_baseline_reports():
    reset_inputs()

    assert SCRIPT.exists(), "expected /app/bin/audit_ingest.sh to exist"
    mode = SCRIPT.stat().st_mode
    assert mode & stat.S_IXUSR, "audit_ingest.sh must be executable"

    script_text = SCRIPT.read_text().lower()
    assert script_text.startswith("#!/usr/bin/env bash") or script_text.startswith("#!/bin/bash")
    assert not re.search(r"\b(python|python3|perl|ruby)\b", script_text)

    run_audit(cwd="/")
    assert_reports_match_expected()


def test_script_is_idempotent_and_recomputes_after_input_changes():
    reset_inputs()
    run_audit(cwd="/tmp")

    (REPORT_DIR / "status_summary.tsv").write_text("stale data must be replaced\n")
    with (RAW_DIR / "access.log").open("a") as access_log:
        access_log.write(
            "2026-05-18T12:04:45Z 192.0.2.44 GET /retry-again 503 33 req-015\n"
        )
        access_log.write(
            "2026-05-18T12:04:50Z 192.0.2.44 GET /retry-final 503 35 req-016\n"
        )
        access_log.write(
            "2026-05-18T12:05:00Z 198.51.100.10 GET /teapot 418 - req-017\n"
        )
    with (RAW_DIR / "jobs.tsv").open("a") as jobs_file:
        jobs_file.write("ingest-107\tqa\tfailed\t1779107000\t1779107010\t300\n")
        jobs_file.write("ingest-108\tqa\tsuccess\t1779107000\t1779107605\t600\n")

    run_audit(cwd="/tmp")
    assert_reports_match_expected()

    before = {name: (REPORT_DIR / name).read_text() for name in [*REPORT_FILES, "manifest.sha256"]}
    run_audit(cwd="/tmp")
    after = {name: (REPORT_DIR / name).read_text() for name in [*REPORT_FILES, "manifest.sha256"]}
    assert after == before, "running the script twice with unchanged inputs must be stable"
