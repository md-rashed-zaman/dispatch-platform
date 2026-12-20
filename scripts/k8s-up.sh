#!/usr/bin/env bash
# Dispatch on a local Kubernetes cluster (step 5.2): a kind cluster, the infrastructure as plain manifests
# (infra/k8s), the app from its Helm chart (infra/helm/dispatch), and the seed. Run it again to update;
# every step is safe to repeat. Afterwards the app answers at http://localhost:8080, as with compose, so
# scripts/demo-phase4.sh works unchanged.
#
# GITOPS=1: instead of installing the chart from this checkout, install Argo CD and let it deploy what the deploy
# branch says (the last commit that passed CI, its image from GHCR; ADR 0024).
#
# Needs: docker, kind, kubectl, helm. Stops the compose stack first (same ports, and memory).
# Remove it all: kind delete cluster --name dispatch
set -euo pipefail
cd "$(dirname "$0")/.."

CLUSTER=dispatch
GITOPS=${GITOPS:-0}
ARGOCD_VERSION=v3.6.7
COMPOSE=(docker compose -f infra/compose/docker-compose.yml)
say() { printf '\e[1m== %s\e[0m\n' "$1"; }

say "Stopping the compose stack (its data stays in its volumes)"
"${COMPOSE[@]}" stop > /dev/null 2>&1 || true

if ! kind get clusters 2> /dev/null | grep -qx "$CLUSTER"; then
  say "Creating the kind cluster"
  kind create cluster --config infra/kind/cluster.yaml --wait 2m
fi
kubectl config use-context "kind-$CLUSTER" > /dev/null

say "Images: the app (from the Maven jar, step 5.1) and Postgres with PostGIS and pgvector"
if [[ $GITOPS == 0 && ${BUILD:-1} == 1 ]]; then
  (cd app && ./mvnw -q -DskipTests package)
  docker build -q -t dispatch-app:local app > /dev/null
fi
docker image inspect dispatch-postgres:local > /dev/null 2>&1 || "${COMPOSE[@]}" build postgres
kind load docker-image --name "$CLUSTER" dispatch-postgres:local
if [[ $GITOPS == 0 ]]; then
  # Tagged by content: a new build changes the pod template, so Helm rolls the pods; an unchanged one doesn't.
  TAG=$(docker image inspect -f '{{.Id}}' dispatch-app:local | cut -d: -f2 | cut -c1-12)
  docker tag dispatch-app:local "dispatch-app:$TAG"
  kind load docker-image --name "$CLUSTER" "dispatch-app:$TAG"
fi

say "Secrets and configuration files (local values only; production: External Secrets)"
apply() { kubectl apply -f - > /dev/null; }
secret_args=(--from-literal=POSTGRES_USER=dispatch --from-literal=POSTGRES_PASSWORD=dispatch
  --from-literal=DB_APP_PASSWORD=dispatch_app --from-literal=S3_ACCESS_KEY=dispatch
  --from-literal=S3_SECRET_KEY=dispatch-secret)
# The Gemini key only from the environment (export $(grep ^GEMINI_API_KEY= .env)); without it the AI features
# answer "unavailable" and the rest works.
[[ -n ${GEMINI_API_KEY:-} ]] && secret_args+=(--from-literal=GEMINI_API_KEY="$GEMINI_API_KEY")
kubectl create secret generic dispatch-secrets "${secret_args[@]}" --dry-run=client -o yaml | apply
kubectl create secret generic seaweedfs-s3 --from-file=infra/compose/seaweedfs/s3.json --dry-run=client -o yaml | apply
kubectl create configmap keycloak-realm --from-file=infra/compose/keycloak/dispatch-realm.json \
  --dry-run=client -o yaml | apply

say "Infrastructure: Postgres, Kafka, Keycloak, Redis, SeaweedFS, Mailpit"
kubectl apply -k infra/k8s > /dev/null
for workload in statefulset/postgres statefulset/kafka statefulset/seaweedfs deployment/redis deployment/mailpit \
  deployment/keycloak; do
  kubectl rollout status "$workload" --timeout=5m
done

if [[ $GITOPS == 1 ]]; then
  say "Argo CD $ARGOCD_VERSION (core: no UI or API server), then the app from the deploy branch"
  # Argo CD now owns the app: a release installed by the other mode would fight it
  helm status dispatch > /dev/null 2>&1 && helm uninstall dispatch --wait
  kubectl create namespace argocd --dry-run=client -o yaml | apply
  kubectl apply -n argocd --server-side --force-conflicts > /dev/null \
    -f "https://raw.githubusercontent.com/argoproj/argo-cd/$ARGOCD_VERSION/manifests/core-install.yaml"
  for workload in statefulset/argocd-application-controller deployment/argocd-repo-server deployment/argocd-redis; do
    kubectl -n argocd rollout status "$workload" --timeout=5m
  done
  kubectl apply -f infra/gitops/root.yaml > /dev/null
  timeout 5m bash -c 'until kubectl get deployment dispatch > /dev/null 2>&1; do sleep 5; done'
  kubectl rollout status deployment/dispatch --timeout=8m
  kubectl -n argocd get applications
else
  say "The app, from its Helm chart"
  helm upgrade --install dispatch infra/helm/dispatch --set image.tag="$TAG" --wait --timeout 8m
fi

if [[ $(kubectl exec postgres-0 -- psql -U dispatch -d dispatch -tAc 'select count(*) from company') == 0 ]]; then
  say "Seed data (the app's migrations ran first)"
  kubectl exec -i postgres-0 -- psql -q -U dispatch -d dispatch -v ON_ERROR_STOP=1 < infra/seed/dev-seed.sql
fi

kubectl get pods -o wide
say "Ready: http://localhost:8080 (API), http://localhost:8180 (Keycloak), http://localhost:8025 (Mailpit)"
