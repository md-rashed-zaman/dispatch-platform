# Load test: a pool deadlock found and fixed, and where the ceiling is

k6 against the whole system on one laptop (step 5.5). Three scenarios: dispatchers searching technicians, a burst of published jobs, and an accept storm.

| Scenario | Result |
|---|---|
| **Publish burst**: 300 jobs from 50 dispatchers at once | Before: **63% of publishes failed**, the pool deadlocked. After the fix: **0 failures**, 300 of 300 jobs got offers, p95 8.3 s from publish to offers. |
| **Accept storm**: 1,000 accepts at the same moment on 100 jobs | **Exactly 100 winners**, 0 double assignments, every work order agrees with its accepted offer. |
| **Search**: `GET /api/technicians/nearby` | **360 requests/s** at 10 ms median (5 users). At 200 users, the same throughput or less: the extra users only queue. |

## Setup

- Machine: 4-core laptop, 8 GB RAM. The app (`java -jar`, JDK 21, defaults: 200 Tomcat threads, 10 DB connections), Postgres, Keycloak, Kafka, Redis, the Grafana LGTM stack and k6 itself all share those 4 cores. Absolute numbers are this laptop's; the comparisons between runs are the point.
- Data: the dev seed (50,000 technicians across Bangladesh). Every scenario signs in through Keycloak and goes through the full stack: JWT check, row-level security, tracing at 100%, the outbox, Kafka.
- `RATE_LIMIT_ENABLED=false`: the per-company limit (100 a minute) would otherwise answer 429 and the test would measure the limiter.
- No Gemini key: routing's embedding call fails fast, the circuit breaker opens, and routing ranks without the semantic score (the documented fallback, [failure-modes.md](../failure-modes.md)).
- Noise: the same search run (200 users, defaults) gave 265 to 325 requests/s across three runs. Differences smaller than about 15% below are noise.

## 1. The bottleneck: a connection pool deadlock under a publish burst (fixed)

**Symptom.** 50 dispatchers creating and publishing 300 jobs: 23% of creates and 63% of publishes failed after exactly 3 s (the pool's wait limit), and only 86 of 300 jobs got published. The app logged 489 `Connection is not available ... (total=10, active=10, waiting=56)`.

**How it was found.**

1. The pool metrics said 10 of 10 connections in use and about 56 requests waiting, **while the host CPU was 47 to 69% idle**. A full pool with idle CPU means connections are held by threads that aren't working.
2. Three thread dumps 2 s apart. Every waiting thread was parked in `getConnection`, and no thread was running SQL. One stack gave it away: a request thread still inside the commit of its own transaction (`processCommit` → `triggerAfterCompletion`) was running `WorkOrderMetrics.on`, and from there opening a **new** transaction (`REQUIRES_NEW`, `DefaultEventPublicationRegistry.markProcessing`) and waiting for a second connection.

**Cause.** `WorkOrderMetrics.on` (a counter) and `TechnicianProfiles.on` (a cache evict) were synchronous `@TransactionalEventListener`s. Spring Modulith records every transactional listener in its event publication table, in a new transaction. A synchronous listener runs on the committing thread, and Spring returns that thread's connection only after the after-commit callbacks finish. So each publish needed **two connections at once**. With 10 connections and 50 request threads plus 8 async threads, every connection ended up held by a thread waiting for another one, until the 3 s timeout broke the cycle.

**Fix.** Neither listener needs guaranteed delivery, so both are now a plain `@EventListener` that registers an after-commit callback, with no database work and no Modulith record ([`WorkOrderMetrics`](../../app/src/main/java/dev/rashed/dispatch/workorder/WorkOrderMetrics.java), [`TechnicianProfiles`](../../app/src/main/java/dev/rashed/dispatch/technician/TechnicianProfiles.java)). A new architecture rule (`ModularityTests.transactionalEventListenersRunOnTheirOwnThread`) fails the build if any transactional listener is synchronous; it failed on exactly these two before the fix.

| Publish burst, 300 jobs, 50 users | Before | After |
|---|---|---|
| Failed creates / publishes | 23% / 63% | **0% / 0%** |
| Jobs published | 86 of 300 | **300 of 300** |
| Request median / p95 | 3.02 s / 3.68 s (the timeout) | **558 ms / 1.30 s** |
| Pool timeouts in the log | 489 | **0** |
| Jobs with offers | 60 of 86 | **300 of 300** |
| Publish to offers, median / p95 | 7.9 s / 13.9 s (of those routed) | 7.1 s / 8.3 s (max 8.5 s) |

Routing runs after the commit on Spring's default async executor (8 threads), so a burst of 300 queues behind them and the median job waits 7 s for its offers. That is a queue, not a failure; section 5 shows what happens when it's removed.

## 2. Accept storm: 1,000 concurrent accepts

100 jobs published at one site, so the same 10 nearest technicians hold all 1,000 offers. Each technician then sends all 100 accepts at once.

| | Pool 10 (default) | Pool 20 |
|---|---|---|
| Winners | **100** (one per job) | **100** |
| Already taken (409) | 871 | 896 |
| 503 (pool wait over 3 s) | 29 (2.9%) | 4 (0.4%) |
| Median / p95 | 974 ms / 2.87 s | 796 ms / 2.21 s |
| Double assignments | **0** | **0** |

The losers queue on the work order's row lock while holding a connection, and lock waits use no CPU, so a bigger pool helps here. The 503s carry `Retry-After`, and accepting an offer you already won returns it again, so the app's retry is safe. The check after each run (`accept-check.sql`) confirms one accepted offer per job and that the work order names the same technician.

## 3. Search: where the ceiling is

| Search, defaults | 5 users | 200 users |
|---|---|---|
| Throughput | **361 requests/s** | 265 to 325 requests/s |
| Median / p95 / p99 | **10 ms / 26 ms / 37 ms** | 532 to 638 ms / 1.5 to 1.8 s / 2.0 to 2.5 s |
| Connection held per request | 7.8 ms | 32 ms |
| Wait for a connection | 0 ms | 644 ms |

Little's law (requests in flight = throughput × time each one takes) explains it: 10 connections ÷ 32 ms ≈ 310 requests/s, which is what 200 users get. The SQL itself takes about 3 ms. At 200 users the host is at 0% idle (the app and Postgres take about 1.3 cores each, the trace backend almost one), so a thread holding a connection keeps losing the CPU. The hold time grows fourfold, and the throughput drops instead of rising. Nearly all of the 600 ms median is waiting for a connection.

Where the app's CPU goes (JFR, request threads, self time): Tomcat header parsing 24%, JWT signature check 17%, metrics and observations 10%, Spring Security 9%. Our own code is 0.9% and JDBC 2.7%. There is no single hot spot left to fix; the next step is more cores, not code.

## 4. Things that didn't help search (and why)

| Change, search at 200 users | Throughput | p99 | Errors | Why |
|---|---|---|---|---|
| Defaults (3 runs) | 265 to 325/s | 2.0 to 2.5 s | 0.03 to 0.18% | |
| Pool 20 | 287/s | 2.2 s | 0.05% | CPU-bound: more connections mean more Postgres backends sharing the same 4 cores |
| Tomcat threads 200 → 30 | 263/s | **1.2 s** | **0%** | Same throughput, but the queue moves from the pool (3 s limit, then 503) to Tomcat's accept queue (no limit, first come first served): no errors and half the tail |
| Trace sampling 100% → 10% | 284/s | 2.4 s | 0.12% | The trace backend went from 91% to 8% of a core, but the app and Postgres were the queue |
| Virtual threads | 280/s | 2.6 s | 0.54% | No thread was waiting on I/O for long; see below |

## 5. Virtual threads on vs off

`SPRING_THREADS_VIRTUAL_ENABLED=true`: Tomcat and `@Async` use virtual threads instead of pools.

| | Platform threads | Virtual threads |
|---|---|---|
| Search throughput / p99 / errors | 325/s / 2.0 s / 0.03% | 280/s / 2.6 s / 0.54% |
| Publish burst: failed requests | 0% | 2.2% |
| Publish to offers, median | 7.1 s | **1.5 s** |
| Pool timeouts in the log (publish) | 0 | 210 |

Virtual threads make waiting cheap, so they help when threads are the limit and most of their time is spent waiting on I/O. Here the limits are 4 cores and 10 connections. They did remove the 8-thread routing queue, so jobs got offers five times sooner. But that queue was also the backpressure: with no cap, every routing and every request reached the pool at once, and some waited past 3 s. With virtual threads, the limit has to be set where the scarce resource is (the pool, or a semaphore in front of routing). The defaults stay on platform threads.

## Also found, and fixed

- **A listener that failed was retried only on restart.** During these runs (the deadlock, then virtual threads), 94 routing and payment events ended `FAILED` in `event_publication`. Spring Modulith redelivers them on the next start (`republish-outstanding-events-on-restart`) but not before, so those jobs had no offers until someone restarted the app. Now [`FailedEventRetry`](../../app/src/main/java/dev/rashed/dispatch/FailedEventRetry.java) resubmits failed listeners every minute, once they are a minute old, up to 5 attempts; after that the row stays `FAILED` for a person to look at. One instance at a time (ShedLock). `PublishRoutingTests.routingThatFailsOnceIsRetried` makes routing fail once and waits for the offers: it timed out before the fix.

## Left as it is

- **Default pool and thread sizes.** The laptop shares its cores with every dependency and the load generator, so tuning on it would tune for the laptop. The numbers above are the case for re-measuring on the deployment's own hardware.

## Reproduce

```bash
# Stack and seed as in the README, then the app with the rate limit off:
cd app && ./mvnw package -DskipTests && RATE_LIMIT_ENABLED=false java -jar target/dispatch-0.0.1-SNAPSHOT.jar
```

```bash
docs/perf/k6/run.sh search.js                     # VUS=5 for the light-load row
```

```bash
LABEL=burst docs/perf/k6/run.sh publish.js
docker compose -f infra/compose/docker-compose.yml exec -T postgres psql -U dispatch -d dispatch -v run=burst < docs/perf/k6/routing-latency.sql
```

```bash
SITE=23.793,90.413 SKILLS=cctv JOBS=100 LABEL=storm docs/perf/k6/run.sh publish.js
docs/perf/k6/technicians.sh storm                 # Keycloak users for the 10 offered technicians
PUBLISHED=storm docs/perf/k6/run.sh accept.js
docker compose -f infra/compose/docker-compose.yml exec -T postgres psql -U dispatch -d dispatch -v run=storm < docs/perf/k6/accept-check.sql
```

k6 runs in the `grafana/k6` container; summaries go to `docs/perf/k6/results/` (not committed). Variants above are environment variables on the app: `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=20`, `SERVER_TOMCAT_THREADS_MAX=30`, `TRACING_SAMPLING_PROBABILITY=0.1`, `SPRING_THREADS_VIRTUAL_ENABLED=true`. Connection hold and wait times come from the `hikaricp.connections.usage` and `hikaricp.connections.acquire` timers (`/actuator/metrics`, as `ops.admin`).
