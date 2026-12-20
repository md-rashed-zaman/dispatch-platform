# OWASP API Security Top 10 (2023): Dispatch checklist

Step 5.6. Each category: how Dispatch handles it, and what this pass found. Findings were reproduced against the running app before fixing, and each fix has a test.

| | Category | Verdict | How |
|---|---|---|---|
| API1 | Broken object level authorization | Covered | Postgres row-level security per company (ADR 0003) and Hibernate `@TenantId`. Technicians reach jobs, offers and photos only through queries filtered by their `technician_id`. Another company's work order, or another technician's offer, is a 404. |
| API2 | Broken authentication | Covered (API), partial (dev realm) | JWT signature, issuer and audience `dispatch-api`; 5-minute tokens; `tenant_id` and `technician_id` claims set by Keycloak admins only. The dev realm has the password-grant CLI client and no brute-force protection: fine locally, not for production. |
| API3 | Broken object property level authorization | Covered | Request records have no status, company, technician or amount fields; lifecycle changes are separate action endpoints. Responses are view records, not entities. |
| API4 | Unrestricted resource consumption | Partial | Per-company and per-technician rate limits (Redis, fail open, ADR 0010), page size at most 100, 30 files of 10 MB per work order, 100 AI calls per company per day. **Fixed:** technician skills unbounded (below). Open: see "Still open". |
| API5 | Broken function level authorization | Covered | `@PreAuthorize` on every service class; the MCP tools call the same services with the user's own token (ADR 0019). **Fixed:** actuator open to any signed-in user (below). |
| API6 | Unrestricted access to sensitive business flows | Partial | First accept wins atomically (ADR 0005), payments need an Idempotency-Key (ADR 0016), payouts only from captured payments. **Fixed:** suspended technicians could still accept work (below). |
| API7 | Server-side request forgery | Covered | Outbound URLs come from configuration only. **Fixed:** the local payment page could be told to POST anywhere (below). |
| API8 | Security misconfiguration | Partial | No CORS (one origin behind the proxy), generic problem responses without stack traces, non-root read-only container (ADR 0020). The fake payment provider is on by default for local and demo use; production must set `SSLCOMMERZ_FAKE=false`. |
| API9 | Improper inventory management | Partial | One API, one version, documented by OpenAPI. `/v3/api-docs` and Swagger UI are public in every environment: harmless for a portfolio project, to be switched off in production. |
| API10 | Unsafe consumption of APIs | Covered | Payment callbacks are never trusted: the app asks the provider again and checks transaction id, amount, currency and risk (ADR 0015). Model output is checked against a closed list (ADR 0014). |

## Fixed in this pass

1. **Actuator open to every role.** A technician could read `/actuator/metrics/dispatch.ai.cost.usd`, whose `tenant` tag lists every company and its AI spend, plus `/actuator/modulith` and the list of every endpoint in `http.server.requests`. Now everything under `/actuator` except health needs `PLATFORM_ADMIN`. Nothing scraped it; metrics leave by OTLP push. Test: `SecurityTests.actuatorIsForPlatformAdminsOnly`.
2. **Server-side request forgery and a script URL through the fake payment provider.** Without a token, anyone could create a payment session whose `ipn_url` named an internal address: paying it made the server POST there (reproduced with a listener on 127.0.0.1). The `success_url` could be `javascript:...`, placed in the pay page's auto-submitted form on the API's origin. Its sessions also had no limit. Now every callback URL must be one of this API's payment endpoints, and open sessions are capped at 1,000. Test: `FakeSslCommerzTests`.
3. **Unbounded technician skills.** A technician could save 500 skills of 240 characters each; the skills of every verified technician go into every company's AI prompts (the skill catalog), so this is prompt text and token cost one person controls. A malformed code answered 500. Now at most 20 skills of at most 40 characters, checked at the API (400) and in `Skill`. Test: `TechnicianProfileCacheTests.skillsAreBoundedAndBadOnesAre400`.
4. **Suspended technicians could accept work.** Offers sent before a suspension stayed open and could be accepted. Accepting now checks, uncached, that the technician is verified (403 otherwise). Test: `OfferApiTests.aTechnicianSuspendedAfterTheOfferCannotAcceptIt`.

## Still open, ranked

- **Skill vocabulary is whatever technicians type.** Even bounded, a code like `ignore-the-list` reaches other companies' prompts. Model output is still checked against the list, so it can only pick a listed skill. Fix: a curated vocabulary that platform admins approve.
- **Technician location by trilateration.** `GET /api/technicians/nearby` returns a cursor that holds the exact distance, so three searches place a technician's home. Fix: encrypt cursors (the distance is needed for keyset paging) and keep shown distances rounded.
- **Shared embedding quota.** Editing a draft and asking for matches makes one embedding call per new text, with no per-company budget, so one company can use up the shared free tier and semantic matching falls back for all. Fix: count embeddings in the per-company AI budget.
- **Live update connections.** No per-company cap on open `GET /api/live/work-orders` streams (each held 30 minutes). Fix: a per-company limit on concurrent streams.
- **Anonymous payment callbacks are not rate limited.** Each one makes one call to the provider; it needs a real, unguessable transaction id. Fix: a per-address limit for anonymous requests.
- **Suspended technicians can still start and submit jobs already assigned to them.** A dispatcher reassigns them (the assistant's reassign checks status). Whether a suspension should also stop work in progress is a business decision.
- **Auto-approval looks at any confirmed photo on the work order**, not only those of this submission.

## Scanning in CI

- **gitleaks** scans the whole Git history on every push. The only finding was the test-only JWT signing key, allowed by path in `.gitleaks.toml`.
- **Trivy** scans the built image (OS packages and jars) and fails the build on HIGH or CRITICAL vulnerabilities that have a fix. The first scan found six HIGH, no CRITICAL:
  - Four in jars that come in transitively. lz4-java (1.11.4) and snappy-java (1.1.10.9) come with kafka-clients; guava (33.7.2-android) comes with the Gemini starter. The pom pins the fixed versions until the parents ship them.
  - Two in the distroless base (glibc, OpenSSL). Debian has fixes, but the newest distroless digest doesn't include them yet. They are listed in `.trivyignore.yaml` with an end date of 2027-01-31, after which the build fails again.
- **Dependabot** opens weekly grouped PRs for Maven, npm, GitHub Actions, base image digests and the compose file (`.github/dependabot.yml`).
