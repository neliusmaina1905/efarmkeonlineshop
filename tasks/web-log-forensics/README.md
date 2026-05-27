# web-log-forensics — Terminal-Bench Task

A Bash/Linux Expert assessment task. The agent must analyse an Apache
Combined-Log-Format access log and emit a structured JSON forensics
report describing top callers, scanner IPs, error hotspots, total bytes
served, and the peak hour.

## Layout

```
.
├─ Dockerfile             # Image used to run the agent (and that the agent works inside)
├─ docker-compose.yaml    # Compose file used by the terminal-bench harness
├─ task.yaml              # Task instruction + metadata
├─ solution.sh            # Reference (oracle) solution — proves the task is solvable
├─ run-tests.sh           # Test runner invoked by the harness after the agent finishes
├─ tests/
│   └─ test_outputs.py    # pytest validation of /app/report.json
├─ data/
│   └─ access.log         # The fixture the agent must analyse (copied into the image)
└─ _dev/                  # NOT shipped to the agent — developer artifacts:
    ├─ generate_log.py    # Regenerates data/access.log deterministically + truth
    └─ expected_report.json   # Ground-truth report the oracle solution produces
```

The Dockerfile only `COPY`s the `data/` directory. Everything else under
`_dev/` is reviewer-facing only; the agent cannot see it at runtime.

## Validation

* `solution.sh` runs in the published `ghcr.io/laude-institute/t-bench/ubuntu-24-04`
  base image with no extra packages (uses bash + mawk + sort + uniq + python3
  for final JSON encoding).
* The oracle output exactly matches `_dev/expected_report.json` and passes
  all 13 assertions in `tests/test_outputs.py`.
* With no agent action (`nop`), `report.json` is absent and 12 of 13 tests
  fail at fixture setup — the task therefore differentiates clearly between
  an empty solution and a correct one.

## Reproducing the fixture

```bash
python3 _dev/generate_log.py
```

Regenerates `data/access.log` and `_dev/expected_report.json` from the
specification embedded in `_dev/generate_log.py`. The PRNG is seeded so
the result is bit-stable.
