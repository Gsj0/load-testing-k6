# Load testing with k6: a practice API

Four k6 scenarios against a small API that runs on the same machine: smoke, load, stress and spike. Each one has thresholds written into the script, so a run that gets slow or starts erroring fails the same way a functional test would.

The target is `mock-api/server.py`, a ~120 line Python server with products, paging, a 404 path, a write path and a configurable artificial delay. That choice is deliberate: pointing a load generator at a free public API would be rude, and the numbers would say more about someone else's traffic than about my scripts.

**Last run: all four scenarios met their thresholds, 15 December 2026, k6 v0.54.0.** The numbers are in the table below and the raw output is in `results/`.

## Scenarios

| Script | Executor | The question it answers | Thresholds |
| --- | --- | --- | --- |
| `scenarios/smoke.js` | 1 VU, 10 iterations | Does the API work at all? Every check must pass before any load run means anything. | `checks == 100%`, `http_req_failed == 0` |
| `scenarios/load.js` | ramping VUs, 0 to 20, held 20s | Does it hold the traffic we expect, with the write path included? | `p(95) < 300ms`, `p(99) < 800ms`, `http_req_failed < 1%` |
| `scenarios/stress.js` | ramping VUs, 50 to 300 | Where does it start to hurt? The run is allowed to degrade; it fails only if the API collapses. | `http_req_failed < 25%` |
| `scenarios/spike.js` | ramping VUs, 0 to 50 in 5s | What happens on a sudden jump, and does it recover? | `p(95) < 1500ms`, `http_req_failed < 5%` |

The smoke script covers the full surface once: health, list, single product, a 404, a 201 order, and a 422 for an order with no product. The two negative requests declare their expected status with `http.expectedStatuses`, so a deliberate 404 is not counted as a failed request and `http_req_failed` stays meaningful.

## Results from a real run

Local machine, k6 and the API on the same host, 15 December 2026.

| Scenario | Requests | Throughput | p95 | Failed | Checks |
| --- | --- | --- | --- | --- | --- |
| smoke | 60 | 145 req/s | 8.11 ms | 0.00% | 130 / 130 |
| load | 1,438 | 31.6 req/s | 8.41 ms | 0.00% | 2,734 / 2,734 |
| stress | 16,605 | 254 req/s | 8.31 ms | 0.00% | 16,605 / 16,605 |
| spike | 3,693 | 122 req/s | 8.28 ms | 0.00% | 3,693 / 3,693 |

Raw output: `results/smoke.txt`, `results/load.txt`, `results/stress.txt`, `results/spike.txt`.

## What these numbers do and do not mean

They mean the scripts work, the thresholds are wired correctly, and the target survived 300 virtual users and 254 requests per second with no errors.

They do **not** mean the target can take production traffic. The API is a Python `ThreadingHTTPServer` on loopback, every request sleeps 5 to 8 ms on purpose, and the client and the server share one CPU. The knee I was looking for never appeared in this range, so this run does not tell you where the limit is. Finding it would need a real target, a bigger box or a distributed generator, and it would need the delay removed so latency measures the work rather than the sleep.

The first run of the smoke scenario did fail, and the fix is in the repository: k6 counts any non-2xx response as a failed request, so the deliberate 404 and 422 checks made `http_req_failed` read 33%. Declaring the expected status on those two requests is the correct fix; loosening the threshold would have hidden a real signal.

## How to run it

```bash
# 1. get k6 (a single static binary)
curl -sSL -o k6.tgz https://github.com/grafana/k6/releases/download/v0.54.0/k6-v0.54.0-linux-amd64.tar.gz
tar xzf k6.tgz && sudo mv k6-v0.54.0-linux-amd64/k6 /usr/local/bin/

# 2. start the practice API
python3 mock-api/server.py --port 8081 &

# 3. run a scenario
k6 run scenarios/smoke.js
k6 run scenarios/load.js
```

Or use the wrapper, which starts the server, runs one scenario, saves the output under `results/` and stops the server:

```bash
./run-scenario.sh scenarios/load.js load
```

Point the scripts at a different API with `BASE_URL`:

```bash
BASE_URL=https://staging.example.com k6 run scenarios/load.js
```

Raise the artificial delay to see the thresholds bite:

```bash
python3 mock-api/server.py --delay-ms 400 &
k6 run scenarios/load.js     # p95 will cross 300ms and the run fails
```

## CI

`.github/workflows/k6.yml` installs k6, starts the practice API, runs smoke and load on every push, and uploads the results as build artifacts. The stress and spike runs stay local: they take over a minute each and they are a probe, not a gate.

## Notes

- Thresholds live in the scripts, next to the scenario they belong to, so a change in expectations is visible in review.
- `lib/config.js` holds the base URL and the request mix, so the four scenarios do not each re-declare the target.
- The mock API sets `disable_nagle_algorithm`, without which the delayed-ACK dance added about 40 ms to every local request and the latency numbers were measuring TCP behaviour rather than the server.
- No soak test here. A soak needs hours and a stable target, and a four-minute version would only pretend.

## Links

- X post: https://x.com/usifZcs/status/2132808188860752349
- Write-up: https://dev.to/usifz/300-virtual-users-did-not-break-it-and-that-is-the-honest-result-3pp1
- Repository: https://github.com/Gsj0/load-testing-k6
- Tags: #QA #PerformanceTesting #k6 #LoadTesting
