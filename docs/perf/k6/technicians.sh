#!/usr/bin/env bash
# Gives every technician offered a job in one publish.js run a local Keycloak user (load-<technician id>,
# password "password"), so accept.js can sign in as them. Writes their ids to results/<run>-technicians.txt.
#
#   docs/perf/k6/technicians.sh storm-publish
#
# Local stack only: uses the dev Keycloak admin (admin / admin from docker-compose.yml). Safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
run=$1
KEYCLOAK=${KEYCLOAK:-http://localhost:8180}
mkdir -p results
out=results/$run-technicians.txt

docker compose -f ../../../infra/compose/docker-compose.yml exec -T postgres psql -U dispatch -d dispatch -At -c "
  SELECT DISTINCT o.technician_id FROM offer o JOIN work_order w ON w.id = o.work_order_id
  WHERE w.title = 'Load test $run: CCTV and network check'" > "$out"
[[ -s "$out" ]] || { echo "no offers for run $run" >&2; exit 1; }

admin=$(curl -sf "$KEYCLOAK/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli -d username=admin -d password=admin | jq -r .access_token)
api=$KEYCLOAK/admin/realms/dispatch
role=$(curl -sf "$api/roles/TECHNICIAN" -H "Authorization: Bearer $admin")

while read -r id; do
  status=$(curl -s -o /dev/null -w '%{http_code}' "$api/users" -H "Authorization: Bearer $admin" \
    -H 'Content-Type: application/json' -d "{
      \"username\": \"load-$id\", \"enabled\": true, \"emailVerified\": true,
      \"firstName\": \"Load\", \"lastName\": \"Test\", \"email\": \"load-$id@tech.test\",
      \"attributes\": {\"technician_id\": [\"$id\"]},
      \"credentials\": [{\"type\": \"password\", \"value\": \"password\", \"temporary\": false}]}")
  [[ "$status" == 201 || "$status" == 409 ]] || { echo "create load-$id: HTTP $status" >&2; exit 1; }
  user=$(curl -sf "$api/users?username=load-$id&exact=true" -H "Authorization: Bearer $admin" | jq -r '.[0].id')
  curl -sf "$api/users/$user/role-mappings/realm" -H "Authorization: Bearer $admin" \
    -H 'Content-Type: application/json' -d "[$role]"
done < "$out"
echo "$(wc -l < "$out") technicians in $out"
