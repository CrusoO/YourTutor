#!/usr/bin/env bash
# Deploy the newest commit that carries a "tested/..." tag. For when GitHub Actions cannot run (billing).
# Run by yourtutor-pull-deploy.timer every two minutes, as root. NOT TESTED on a real VM: run it by hand first.
# How it is safe: it only moves FORWARD, only to a commit that is on origin/main, only when a person (or the
# helper deploy/tag-tested.sh) has pushed an annotated tag "tested/<time>-<sha>" after the full test run passed.
# It then calls update.sh, which keeps its own checks, lock, health check and rollback.
# A commit whose deploy failed is not tried again until a newer tag arrives.
set -euo pipefail

APP_USER="${APP_USER:-yourtutor}"
APP_DIR="${APP_DIR:-/srv/yourtutor}"
BRANCH="${DEPLOY_BRANCH:-main}"
UPDATE="${UPDATE_SCRIPT:-$APP_DIR/deploy/update.sh}"
STATE_DIR="${STATE_DIR:-/var/lib/yourtutor-pull}"
LOCK="${LOCK_FILE:-/run/yourtutor-pull-deploy.lock}"
log() { echo "pull-deploy: $*"; }
as_app() { if [ -n "${PULL_DEPLOY_NO_SUDO:-}" ]; then "$@"; else runuser -u "$APP_USER" -- "$@"; fi; }

if [ -z "${PULL_DEPLOY_NO_SUDO:-}" ] && [ "$(id -u)" -ne 0 ]; then echo "run as root" >&2; exit 1; fi
mkdir -p "$STATE_DIR"
exec 8>"$LOCK"
flock -n 8 || { log "another run is active"; exit 0; }
cd "$APP_DIR"

# Fetch the branch and the tested tags. Tags are never forced: a moved tag is ignored, not followed.
as_app git fetch -q origin "$BRANCH" 'refs/tags/tested/*:refs/tags/tested/*' || log "fetch had a problem, using what is here"

HEAD_SHA=$(as_app git rev-parse HEAD)
FAILED_SHA=$(cat "$STATE_DIR/failed-sha" 2>/dev/null || true)
target=""
tagname=""
# Newest tag first. The first one that is an annotated tag, on origin/<branch> and strictly ahead of this server wins.
while IFS= read -r t; do
  [ -n "$t" ] || continue
  [ "$(as_app git cat-file -t "refs/tags/$t")" = "tag" ] || { log "skip $t (not an annotated tag)"; continue; }
  sha=$(as_app git rev-list -n 1 "refs/tags/$t")
  [ "$sha" != "$HEAD_SHA" ] || { log "newest tested commit ${sha:0:8} is already live"; exit 0; }
  as_app git merge-base --is-ancestor "$sha" "origin/$BRANCH" || { log "skip $t (not on origin/$BRANCH)"; continue; }
  as_app git merge-base --is-ancestor "$HEAD_SHA" "$sha" || { log "skip $t (not ahead of ${HEAD_SHA:0:8})"; continue; }
  target="$sha"; tagname="$t"; break
done < <(as_app git tag --list 'tested/*' --sort=-creatordate)

[ -n "$target" ] || { log "no new tested commit"; exit 0; }
if [ "$target" = "$FAILED_SHA" ]; then log "${target:0:8} failed before; waiting for a newer tag"; exit 0; fi

log "deploying ${target:0:8} ($tagname)"
if DEPLOY_BRANCH="$BRANCH" DEPLOY_SHA="$target" bash "$UPDATE"; then
  rm -f "$STATE_DIR/failed-sha"
  log "done: ${target:0:8} is live"
else
  echo "$target" > "$STATE_DIR/failed-sha"
  log "FAILED for ${target:0:8}; update.sh rolled back if it could. Fix, then push a newer tag."
  exit 1
fi
