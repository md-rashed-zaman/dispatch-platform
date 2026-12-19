#!/usr/bin/env bash
# Runs one k6 scenario from this folder in the grafana/k6 container, against the app on this machine.
#
#   docs/perf/k6/run.sh search.js                    # summary JSON goes to docs/perf/k6/results/
#   VUS=100 HOLD=60s docs/perf/k6/run.sh search.js
#   Accept storm: see accept.js
#
# The app must run with RATE_LIMIT_ENABLED=false: the per-company limit (100 a minute) would answer 429.
set -euo pipefail
cd "$(dirname "$0")"
script=$1
shift
mkdir -p results
name=${LABEL:-${script%.js}}
docker run --rm --network host -u "$(id -u):$(id -g)" -v "$PWD:/scripts" -w /scripts \
  -e API -e KEYCLOAK -e VUS -e HOLD -e JOBS -e SITE -e SKILLS -e PUBLISHED -e LABEL="$name" \
  grafana/k6:latest run --summary-export "results/$name.json" "$script" "$@"
