# nginx-traffic-forensics

Build a small command-line tool called `trafficforensics` and install
it system-wide at `/usr/local/bin/trafficforensics` so it can be
invoked as a normal global command from any working directory.

The tool walks a directory of access logs and prints a single-line
JSON forensic report.

## Inputs

A positional `log_dir` argument is the path to a directory.  The tool
must walk the directory recursively and read every file whose name
ends in `.log` or `.log.gz`.  Files ending in `.log.gz` must be
decompressed transparently with `gzip`.

Each non-blank line in those files must be classified per-line as one
of:

1. **Combined** (the standard nginx combined log format), e.g.

   ```
   10.0.0.1 - - [10/Oct/2023:12:00:00 +0000] "GET /home HTTP/1.1" 200 1024 "-" "Mozilla/5.0"
   ```

   The trailing referer and user-agent fields are required.  The bytes
   field may be `-` (treat as `0`).  Timestamps may carry any timezone
   offset; convert to UTC.

2. **JSON event** (one JSON object per line).  Required keys:

   * `ts` – ISO-8601 timestamp, may end in `Z`
   * `ip`, `method`, `path`, `status` (int), `bytes` (int)
   * `referer`, `ua`

   Optional key:

   * `request_time` – float seconds (e.g. `0.123`)

3. Anything else that fails to parse is **malformed** and contributes
   to `malformed_lines`.  Completely blank lines do not count as
   malformed and do not appear in any aggregation.

## Flags

* `--top K` – how many entries to keep in each top list (default `5`).
* `--burst-threshold N` – the minimum number of 5xx responses observed
  in a single minute that should flag that minute as a burst
  (default `5`, must be `>= 1`).
* `--session-gap-minutes M` – when splitting a single IP's requests
  into sessions, a *strict* gap of more than `M` minutes between
  consecutive requests starts a new session (default `30`).
* `--help` / `-h` must be supported and must mention the program name
  `trafficforensics`.

## Path normalization

Before counting paths into `top_paths` you must normalize each path
exactly as follows:

1. Strip the query string (everything from the first `?` onwards).
2. Split on `/` and rewrite each segment, applying these rules in
   order – the first match wins:
   * a UUID (lowercase `8-4-4-4-12` hex with hyphens) becomes `:uuid`
   * a lowercase hex token of length **16 or more** becomes `:hex`
   * an all-digit segment becomes `:id`
   * everything else is left as-is.
3. Re-join with `/`.

For example `/orders/550e8400-e29b-41d4-a716-446655440000` becomes
`/orders/:uuid`, `/users/123/posts` becomes `/users/:id/posts`, and
`/orders/abcdef0123456789ab/items` becomes `/orders/:hex/items`.

## Bot detection

A request is a *bot* request iff the user-agent matches the regex
`bot|crawl|spider|slurp|curl|wget|python-requests|httpie|scrapy`
case-insensitively.  Everything else is a *human* request.  The two
counts must sum to `total_requests`.

## Sessions

For each IP, sort its timestamps ascending and split into sessions
whenever the gap between consecutive requests is **strictly greater
than** `--session-gap-minutes`.  Then aggregate across all IPs:

* `total` – total number of sessions across the whole log.
* `requests_per_session.mean` – arithmetic mean of session sizes,
  rounded to 4 decimal places.
* `requests_per_session.p50`, `.p95` – integer session sizes computed
  by the **nearest-rank** percentile method on the sorted list of
  session sizes (see below).

## Time buckets and bursts

A minute key is the request's timestamp truncated to whole minutes in
UTC, formatted `YYYY-MM-DDTHH:MM:00Z`.

* `traffic_by_minute` – object mapping every minute key that contains
  at least one parseable request to its request count.
* `burst_minutes` – sorted list of minute keys whose 5xx count is at
  least `--burst-threshold`.

## Response-time percentiles

Compute the p50, p95, and p99 of `request_time` values across every
parseable JSON line that included one, using the **nearest-rank**
method, then round each to 4 decimal places.  If no parseable line
provided a `request_time`, all three values must be `null`.

## Nearest-rank percentile

For a list `xs` sorted ascending of length `n` and a percentile
`p` in `[0, 100]`:

```
idx = ceil(p / 100 * n) - 1
idx = clamp(idx, 0, n - 1)
xs[idx]
```

For `n == 0` the percentile is `null`.

## Output schema

A single JSON line on stdout produced with sorted keys:

```json
{
  "bot_requests": int,
  "burst_minutes": ["YYYY-MM-DDTHH:MM:00Z", ...],
  "files_read": int,
  "human_requests": int,
  "malformed_lines": int,
  "methods": {"GET": int, ...},
  "response_time_seconds": {"p50": float|null, "p95": float|null, "p99": float|null},
  "sessions": {
    "total": int,
    "requests_per_session": {"mean": float, "p50": int, "p95": int}
  },
  "status_classes": {"2xx": int, ...},
  "top_paths": [["/path", count], ...],
  "top_referrer_hosts": [["host", count], ...],
  "top_user_agents": [["ua", count], ...],
  "total_requests": int,
  "traffic_by_minute": {"YYYY-MM-DDTHH:MM:00Z": int, ...},
  "unique_ips": int
}
```

All `top_*` lists are sorted by count descending, ties broken by the
key string ascending, and truncated to `--top`.

The tool must exit with status `0` on success.

This is a rough draft and may be reworded.
