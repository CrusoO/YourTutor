#!/usr/bin/env bash
# Run on the developer machine AFTER the full test suite passed for this exact commit.
# Pushes an annotated tag "tested/<time>-<sha>" to the deploy remote; the server's pull-deploy timer then deploys it.
# Usage: deploy/tag-tested.sh "full suite: 7346 passed, 0 new failures; walked /ask locally"
set -euo pipefail
REMOTE="${DEPLOY_REMOTE:-deploy}"
BRANCH="${DEPLOY_BRANCH:-main}"
MSG="${1:-}"
[ "${#MSG}" -ge 15 ] || { echo "give the test evidence as one sentence (at least 15 characters)" >&2; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "uncommitted changes: commit them first" >&2; exit 1; }
SHA=$(git rev-parse HEAD)
REMOTE_SHA=$(git ls-remote "$REMOTE" "refs/heads/$BRANCH" | cut -f1)
[ "$REMOTE_SHA" = "$SHA" ] || { echo "$REMOTE/$BRANCH is at ${REMOTE_SHA:0:8}, HEAD is ${SHA:0:8}: push HEAD to $BRANCH first" >&2; exit 1; }
TAG="tested/$(date -u +%Y%m%d-%H%M)-${SHA:0:8}"
git tag -a "$TAG" -m "$MSG" "$SHA"
git push "$REMOTE" "refs/tags/$TAG"
echo "pushed $TAG; the server deploys it within a few minutes (journalctl -u yourtutor-pull-deploy)"
