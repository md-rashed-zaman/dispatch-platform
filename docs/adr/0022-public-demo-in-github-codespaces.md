# 22. The public demo runs in GitHub Codespaces

Date: 2026-12-03
Status: Accepted

## Context

Step 5.3 puts Dispatch on the internet so a reviewer can use it. The plan was an Oracle Cloud Always Free ARM VM (4 cores, 24 GB) with k3s. Oracle's sign-up needs a card that works for international payments, and none is available now.

The whole system needs about 6 GB of RAM: the app (1 GiB), Postgres with PostGIS and pgvector, Kafka, Keycloak, SeaweedFS, Redis, Mailpit and the Grafana stack. Free tiers that take no card are far smaller:

- Render's free web service: 512 MB, sleeps after 15 minutes, no Kafka.
- Vercel: static sites and functions, no long-running JVM.
- Neon or Supabase: a database only; the rest still needs a host.

Splitting the system across free services would mean removing Kafka, Keycloak or the outbox, the parts the project exists to show.

## Decision

1. **The demo runs in a GitHub Codespace**, a 4-core, 16 GB cloud machine. The free monthly allowance covers about 30 hours of this size; the codespace stops itself when idle.
2. **One public address.** Only port 5173 (the Vite server) is public. It serves the web app and proxies `/api`, `/realms` and `/resources` (Keycloak), `/dispatch-media` (presigned photo uploads) and `/fake-sslcommerz`. One origin means no CORS settings and one URL to share.
3. **Users see that address; the app checks it.** Keycloak's `KC_HOSTNAME` is the public address, so tokens name it as their issuer; the app fetches signing keys over localhost (`KEYCLOAK_JWKS_URI`). Presigned photo URLs use a separate public endpoint (`S3_PUBLIC_ENDPOINT`) while the app talks to SeaweedFS directly.
4. **Same compose stack as local development.** `.devcontainer/devcontainer.json` builds images and the jar once; `scripts/codespace-up.sh` starts everything on each start and seeds an empty database.
5. **Oracle and k3s stay in the plan**, for when a card works. The Helm chart (ADR 0021) is the part that carries over.

## Alternatives considered

| Option | Verdict |
|---|---|
| Oracle Cloud Always Free with k3s | The best free host: always on, 24 GB, a real cluster with TLS. Blocked by the card check, not by design. |
| Render, Railway, Fly.io free tiers | 512 MB to 1 GB, or a card required. The app alone needs 1 GiB. |
| A cut-down demo (no Kafka, no Keycloak) | Hides the parts worth reviewing and becomes a second configuration to keep working. |
| Hosting on this PC with a tunnel | 7.6 GB of RAM, and the demo would be down whenever the PC is. |

## Consequences

- Anyone with a GitHub account can start their own copy from the README button, at no cost to the project. The owner's own codespace serves the shared link while it runs.
- The demo is not always on: a stopped codespace takes about 4.5 minutes to start again (measured), and the link changes if the codespace is deleted.
- The free hours are limited, so the codespace has to be stopped after a demo.
- GitHub resets port 5173 to private on every start, and the codespace's own token can't change it, so making it public is one manual step per start (the Ports tab, or `gh codespace ports visibility` from the owner's computer). Until then only the owner can open it, and payments fail, since the app reaches the stand-in provider at the public address.
- No TLS certificates, ingress or secret store to manage here: GitHub terminates HTTPS. Those come back with a real cluster.
