# Dispatch in GitHub Codespaces

The whole system (API, web app, Postgres, Kafka, Keycloak, SeaweedFS, Redis, Mailpit, Grafana) runs on a 4-core, 16 GB cloud machine from GitHub, served at one HTTPS address. Why this and not a VM: [ADR 0022](adr/0022-public-demo-in-github-codespaces.md).

## Start it

1. Click **Open in GitHub Codespaces** in the README (or **Code → Codespaces → Create codespace on main**).
2. The first start builds images, installs the web app and builds the jar: about 10 minutes. Later starts take a few minutes.
3. A browser tab opens on port 5173 when it's ready. Sign in as `dispatcher.meghna` / `password` (other users: `admin.meghna`, `tech.rahim`, `ops.admin`, same password).

The address looks like `https://<codespace-name>-5173.app.github.dev`. Visitors see GitHub's "you are about to access a development port" notice once, then the app.

Optional: add a `GEMINI_API_KEY` [Codespaces secret](https://github.com/settings/codespaces) for the AI features. Without it they answer "unavailable" and everything else works.

## What runs where

| Port | What | Visibility |
|---|---|---|
| 5173 | The web app. Vite also passes `/api`, `/realms`, `/resources` (Keycloak), `/dispatch-media` (photo uploads) and `/fake-sslcommerz` (the stand-in payment page) through to the services. | public |
| 3000 | Grafana | private (your GitHub login) |
| 8025 | Mailpit, every email the app sends | private |

**After each start, make port 5173 public.** GitHub sets it back to private on every start, and the codespace's own token isn't allowed to change it. Private works for you alone (GitHub checks your login), but shared links need public, and so do payments: the app reaches the stand-in payment provider at the public address, as it would reach SSLCommerz. In the **Ports** tab, right-click 5173 → **Port Visibility** → **Public**, or from your own computer:

```bash
gh codespace ports visibility 5173:public -c <codespace-name>
```

## How it works

- `.devcontainer/devcontainer.json`: Java 21, Node 24, Docker in Docker, and an SSH server (for `gh codespace ssh`). Images, `npm ci` and the jar are built once, when the codespace is created.
- `scripts/codespace-up.sh` runs on every start and is safe to run again:
  1. Starts the compose stack, with Keycloak's hostname set to the public address, so tokens name the issuer the browser sees.
  2. Adds the public address to the web client's redirect URIs.
  3. Starts Vite.
  4. Starts the app with the public issuer (`KEYCLOAK_ISSUER_URI`), Keycloak's keys fetched locally (`KEYCLOAK_JWKS_URI`), and presigned photo URLs on the public address (`S3_PUBLIC_ENDPOINT`).
  5. Seeds an empty database.
- Logs: `/tmp/dispatch/web.log` and `/tmp/dispatch/app.log`.

The demo scripts work inside the codespace's terminal: `DEMO_FAST=1 scripts/demo-phase4.sh`. `scripts/demo.sh` also needs ImageMagick 7 (`magick`) for its sample photo, which the codespace doesn't have.

## Cost

Free personal accounts get 120 core-hours a month: about 30 hours of this 4-core machine, plus 15 GB of storage. A codespace stops after 30 minutes without activity; stop it yourself after a demo (**Code → Codespaces → … → Stop codespace**, or `gh codespace stop`). A stopped codespace keeps its data; deleting it frees the storage, and the next one starts from scratch.
