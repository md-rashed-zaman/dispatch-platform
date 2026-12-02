#!/usr/bin/env bash
# Starts Dispatch in a GitHub Codespace (.devcontainer) and serves it at one public HTTPS address: the web app's
# port, 5173. Vite passes the API, Keycloak, the stand-in payment page and photo storage through it, so the browser
# never needs another port. Safe to run again. Logs: /tmp/dispatch/*.log.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${CODESPACE_NAME:?not in a GitHub Codespace}"
PUBLIC="https://${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
LOGS=/tmp/dispatch
COMPOSE=(docker compose -f infra/compose/docker-compose.yml)
mkdir -p "$LOGS"
say() { printf '\e[1m== %s\e[0m\n' "$1"; }
up() { curl -sf -o /dev/null "$1"; }

say "Infrastructure (Postgres, Keycloak, Kafka, SeaweedFS, Redis, Mailpit, Grafana)"
KC_HOSTNAME="$PUBLIC" "${COMPOSE[@]}" up -d --wait postgres keycloak seaweedfs kafka mailpit redis lgtm

say "Keycloak: let the web app sign in from $PUBLIC (the realm file only knows localhost)"
kc() { "${COMPOSE[@]}" exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }
kc config credentials --server http://localhost:8180 --realm master --user admin --password admin > /dev/null
client=$(kc get clients -r dispatch -q clientId=dispatch-web --fields id --format csv --noquotes)
kc update "clients/$client" -r dispatch \
  -s "redirectUris=[\"http://localhost:5173/*\",\"$PUBLIC/*\"]" \
  -s "webOrigins=[\"http://localhost:5173\",\"$PUBLIC\"]" \
  -s "attributes.\"post.logout.redirect.uris\"=http://localhost:5173/*##$PUBLIC/*"

say "Web app"
if ! up http://localhost:5173; then
  # setsid and no stdin: otherwise Vite exits when the codespace's start step ends (the API survived; Vite didn't).
  (cd web && VITE_KEYCLOAK_ISSUER="$PUBLIC/realms/dispatch" setsid nohup npm run dev -- --host 0.0.0.0 \
    < /dev/null > "$LOGS/web.log" 2>&1 &)
fi

say "API"
if ! up http://localhost:8080/livez; then
  [[ -f app/target/dispatch-0.0.1-SNAPSHOT.jar ]] || (cd app && ./mvnw -q -DskipTests package)
  # Tokens name the public address; the app fetches Keycloak's keys locally. GEMINI_API_KEY comes from the
  # codespace's secrets when set.
  KEYCLOAK_ISSUER_URI="$PUBLIC/realms/dispatch" \
    KEYCLOAK_JWKS_URI=http://localhost:8180/realms/dispatch/protocol/openid-connect/certs \
    S3_PUBLIC_ENDPOINT="$PUBLIC" WEB_BASE_URL="$PUBLIC" PAYMENTS_REQUIRED=true \
    PAYMENTS_CALLBACK_BASE_URL="$PUBLIC" SSLCOMMERZ_BASE_URL="$PUBLIC/fake-sslcommerz" \
    setsid nohup java -jar app/target/dispatch-0.0.1-SNAPSHOT.jar < /dev/null > "$LOGS/app.log" 2>&1 &
fi
for _ in $(seq 120); do up http://localhost:8080/readyz && break; sleep 2; done
up http://localhost:8080/readyz || { echo "The API didn't start: see $LOGS/app.log"; exit 1; }

if [[ $("${COMPOSE[@]}" exec -T postgres psql -U dispatch -d dispatch -tAc 'select count(*) from company') == 0 ]]; then
  say "Sample data"
  "${COMPOSE[@]}" exec -T -e PGOPTIONS="-c client_min_messages=warning" postgres psql -q -U dispatch -d dispatch -v ON_ERROR_STOP=1 < infra/seed/dev-seed.sql > /dev/null
fi

say "Ready: $PUBLIC (sign in as dispatcher.meghna / password)"
# The codespace's own token may not change port visibility, and GitHub resets it to private on every start.
# Public is needed for shared links, and for payments: the app reaches the stand-in provider at the public address.
echo "Make port 5173 public: Ports tab, right-click 5173, Port Visibility, Public."
echo "Or from your computer: gh codespace ports visibility 5173:public -c $CODESPACE_NAME"
