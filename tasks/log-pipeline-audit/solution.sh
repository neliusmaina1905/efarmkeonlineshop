#!/bin/bash
set -euo pipefail

mkdir -p /app/bin

cat > /app/bin/audit_ingest.sh <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail

raw_dir="/app/raw"
report_dir="/app/reports"
access_log="$raw_dir/access.log"
jobs_file="$raw_dir/jobs.tsv"

mkdir -p "$report_dir"
tmp_dir="$(mktemp -d)"
cleanup() {
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

{
  printf 'status\tcount\tbytes\n'
  awk '
    NF {
      status = $5
      bytes = ($6 == "-" ? 0 : $6)
      counts[status] += 1
      totals[status] += bytes
    }
    END {
      for (status in counts) {
        printf "%s\t%d\t%d\n", status, counts[status], totals[status]
      }
    }
  ' "$access_log" | sort -k1,1n
} > "$tmp_dir/status_summary.tsv"

{
  printf 'ip\trequests\n'
  awk '
    NF {
      counts[$2] += 1
    }
    END {
      for (ip in counts) {
        printf "%s\t%d\n", ip, counts[ip]
      }
    }
  ' "$access_log" | sort -k2,2nr -k1,1 | head -n 3
} > "$tmp_dir/top_clients.tsv"

awk '
  NF && $5 >= 500 {
    minute = substr($1, 1, 16) "Z"
    counts[minute] += 1
  }
  END {
    for (minute in counts) {
      if (counts[minute] >= 2) {
        print minute
      }
    }
  }
' "$access_log" | sort > "$tmp_dir/error_minutes.txt"

{
  printf 'job_id\towner\tstate\tlate_by_sec\n'
  awk -F '\t' '
    NR == 1 {
      next
    }
    NF {
      duration = $5 - $4
      late_by = duration - $6
      if (late_by < 0) {
        late_by = 0
      }
      if ($3 == "failed" || late_by > 0) {
        printf "%s\t%s\t%s\t%d\n", $1, $2, $3, late_by
      }
    }
  ' "$jobs_file" | sort -k1,1
} > "$tmp_dir/job_audit.tsv"

(
  cd "$tmp_dir"
  sha256sum status_summary.tsv top_clients.tsv error_minutes.txt job_audit.tsv > manifest.sha256
)

install -m 0644 "$tmp_dir/status_summary.tsv" "$report_dir/status_summary.tsv"
install -m 0644 "$tmp_dir/top_clients.tsv" "$report_dir/top_clients.tsv"
install -m 0644 "$tmp_dir/error_minutes.txt" "$report_dir/error_minutes.txt"
install -m 0644 "$tmp_dir/job_audit.tsv" "$report_dir/job_audit.tsv"
install -m 0644 "$tmp_dir/manifest.sha256" "$report_dir/manifest.sha256"
SCRIPT

chmod +x /app/bin/audit_ingest.sh
/app/bin/audit_ingest.sh
