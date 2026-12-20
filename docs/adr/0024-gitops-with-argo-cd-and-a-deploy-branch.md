# 24. GitOps with Argo CD and a deploy branch

Date: 2026-12-20
Status: Accepted

## Context

Step 5.4 turns "CI builds an image" into delivery: every commit that passes CI should end up running, and it should be clear what is running and how to go back.

- The cluster is the local kind cluster (ADR 0021). GitHub's runners can't reach it, so CI can't push a deploy into it.
- Main is protected: changes go through a pull request with the `build` check, and history is linear. A bot can't commit to it.
- The chart and the image must match. A chart change can need a setting that only the new image understands.

## Decision

1. **CI publishes the image.** On main, the `image` job pushes the multi-arch image to GHCR as `ghcr.io/md-rashed-zaman/dispatch-app:<commit>`. There is no `latest`: a tag that moves can't say what is running or be rolled back to. Pull requests build the image without pushing it.
2. **CI records the release on a `deploy` branch.** Once `build`, `image` and `web` pass, the `deploy` job copies `infra/gitops/kind/dispatch.yaml` to the `deploy` branch with both the chart revision and the image tag set to the commit. It makes one commit, `deploy(kind): <subject>`, and never force-pushes. Main stays human-only.
3. **Argo CD pulls.** `GITOPS=1 scripts/k8s-up.sh` installs Argo CD (core: no UI, no API server) and one root Application that watches `infra/gitops/kind` on the `deploy` branch (app of apps). Argo CD syncs automatically, prunes removed resources, and undoes manual edits (self-heal). CI holds no cluster credentials.
4. **Rolling back is a Git operation.** Revert the last commit on `deploy`, or re-run an older CI run's `deploy` job. Argo CD syncs the cluster back to it. The `deploy` branch's history is the release history.
5. **Secrets stay outside Git.** The chart still names an existing Secret, made by the script locally (ADR 0021); in production, External Secrets would fill it.

## Alternatives considered

| Option | Verdict |
|---|---|
| A deploy job that runs `helm upgrade` from CI | The simple push model, and right when CI can reach the cluster. It can't reach a laptop's kind cluster, and in production it means storing cluster credentials in CI. |
| CI commits the new tag to `values.yaml` on main | The usual tutorial version. Main is protected, and a bot commit on every merge would run CI on itself and fill the history. |
| Argo CD Image Updater | Watches the registry and changes the tag itself. One more controller, and the version running would no longer be in Git unless it writes back, which brings back the problem above. |
| A separate config repository | The standard choice when many apps or teams share environments. For one app it is a second repository and a deploy key to manage. A branch gives the same separation. |
| Chart from main, values from the deploy branch (multi-source Application) | Argo CD would deploy chart changes as soon as they merge, possibly before their image exists. Pinning both to one commit avoids that. |
| The full Argo CD install with its UI | Useful for demos, but the API server, UI and Dex cost memory the 7.6 GB machine doesn't have. `kubectl -n argocd get applications` shows the same sync and health. |

## Consequences

- Every merge to main reaches the cluster with nobody touching it. Argo CD checks Git every 3 minutes, and a laptop cluster can't receive webhooks.
- The GHCR package must be public, or the cluster needs a pull secret. GHCR makes a new package private, so making it public is a one-time step in its settings after the first push.
- Argo CD's core install has no `default` project (its API server would create one), so the Applications use a `dispatch` project. That is tighter anyway: this repository only, namespaced resources only, two namespaces.
- Argo CD adds about 150 MB (measured: four containers) to a cluster that already needs most of a 7.6 GB machine. With little free memory, the two app pods can't start inside their 3-minute startup probe and restart until memory frees up.
- Self-heal reverts a field changed by hand within seconds (measured: about 6 s), but a field added by hand survives every sync: Argo CD compares only the fields Git sets.
- The `deploy` branch can be read as the release log: which commit, when, and the PR subject.
- `scripts/k8s-up.sh` without `GITOPS=1` keeps the old fast loop: build locally and install the chart from the checkout, for work that isn't merged yet.
- Production would add environments as folders or branches (staging first, promotion by a reviewed change), a webhook instead of polling, and image signing with a policy that only signed images run.
