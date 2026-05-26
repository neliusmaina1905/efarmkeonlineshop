# nginx-log-stats

Write a small command-line tool called `logstats` and install it
system-wide at `/usr/local/bin/logstats` so it can be invoked as a
normal global command from any working directory.

The tool reads an nginx-style access log (the common "combined" format
that you typically see in `/var/log/nginx/access.log`) and prints a
JSON summary of the file to stdout.

## Usage

```
logstats <path-to-log-file>
logstats <path-to-log-file> --top N
```

Positional argument:

* `logfile` – path to a text file containing nginx access log lines.

Flags:

* `--top N` – how many top URLs to include in the report.  Defaults to
  `5` when the flag is not provided.

A `--help` / `-h` flag must be supported and must mention the program
name `logstats` in the usage line.

## Output

A single JSON document printed to stdout.  The keys you must include
are:

* `total_requests` – integer, number of log lines that parsed cleanly
  as a request.
* `unique_ips` – integer, number of distinct client IPs that appear
  in the parseable lines.
* `status_classes` – object mapping the strings `"2xx"`, `"3xx"`,
  `"4xx"`, `"5xx"` (only the classes that actually appear) to the
  number of requests with a status code in that class.
* `methods` – object mapping HTTP method (e.g. `"GET"`, `"POST"`) to
  the number of requests using that method.
* `top_urls` – array of `[url, count]` pairs, sorted by count
  descending and then by URL ascending for tie-breaking, truncated to
  the value of `--top`.
* `total_bytes` – integer sum of the response size field across all
  parseable lines.  A response size of `"-"` counts as zero.
* `malformed_lines` – integer count of non-blank lines that did not
  parse as a request.  Completely blank lines do not count.

The JSON should be a single line (you can use `json.dumps` with
`sort_keys=True` or any equivalent).

## Notes

* Treat lines that do not match the combined log format as malformed
  and skip them (do not crash).
* Empty lines should be ignored entirely; they are neither requests
  nor malformed lines.
* The tool should exit with status `0` on success.

This is a rough draft and may be reworded.
