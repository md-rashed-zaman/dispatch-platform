# 23. Technician screens in the web app; they poll instead of streaming

Date: 2026-12-13
Status: Accepted

## Context

Technicians had the whole API (offers, accept, start, photo upload, submit) but no screen: a script played the technician in every demo. A real product gives them a phone app. Three questions came up when building one:

1. **Where it lives.** A native app (React Native, Flutter) or pages in the existing React web app.
2. **What a technician reads.** `GET /api/work-orders/{id}` and the list are for company staff: they run under the company's tenant filter, and a technician has no company. After accepting, a technician could not read the job they won, its checklist, or why it was sent back.
3. **How their screen learns about changes.** The dispatcher's live stream (ADR 0007) is per company. A technician works for many companies, so it doesn't fit them.

## Decision

1. **Phone-first pages in the same web app, under `/tech`.** After sign-in, `/api/me` decides: technicians go to `/tech`, company staff to `/work-orders`, each redirected away from the other's pages. The technician pages are separate code-split chunks, so neither side downloads the other's screens. Layout: `design-system/dispatch/pages/technician.md`.
2. **Two read endpoints for technicians:** `GET /api/me/jobs` (their jobs, any status, newest first, keyset pages) and `GET /api/me/jobs/{id}` (one job with its checklist and rejection reason). Both are native queries filtered by the caller's technician id, the way offers already are; row-level security checks the same thing again. Another technician's job is 404.
3. **Technicians poll.** Offers every 15 s, the job list every 30 s, a submitted job every 10 s until it's decided, and at once when the tab comes back into view. A `shortcut:` comment marks it in the code.

## Alternatives considered

| Option | Verdict |
|---|---|
| A native app | Camera, push notifications and offline use are better native. But it is a second codebase and toolchain for a portfolio demo whose point is the backend; and the browser already opens the camera (`capture="environment"`) and uploads straight to storage with the same presigned URLs. A native app can reuse every endpoint here unchanged. |
| Let technicians call `GET /api/work-orders/{id}` | That endpoint returns the company's view and sits behind the staff role on purpose. Opening it to technicians mixes two audiences in one authorization rule. Separate `/api/me/...` endpoints keep "what a technician may see" in one place. |
| A per-technician live stream | The right next step when technicians use it for real: the same SSE code, keyed by technician id instead of company. Not now: offers expire in 30 minutes and approval takes minutes, so 10 to 15 s polling is well inside what matters, and it costs nothing to run at demo scale. |
| Push notifications (Web Push, FCM) or SMS | Needed for a technician whose screen is off; that is what really makes an offer reach someone. It needs a provider and, for SMS, money. The "you got the job" message still goes to `LoggingNotifier` until then. |

## Consequences

Good: the demo shows both sides in two browsers; technicians and dispatchers use the same sign-in, API and design system; no backend change for writes.

Bad / accepted costs: polling means a technician sees a decision up to 10 s late and pays a request every 15 s while the page is open; a technician with the page closed learns nothing (no push yet). One browser holds one Keycloak session, so showing both roles at once needs a second browser or a private window.
