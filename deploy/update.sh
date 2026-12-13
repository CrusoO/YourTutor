#!/usr/bin/env bash
# Update the single VM to the latest code. Run as root: sudo /srv/yourtutor/deploy/update.sh
# (the GitHub deploy workflow runs exactly this). NOT TESTED on a real VM: run it by hand the first time.
# Steps: pull, install packages, migrate the database, rebuild the website, restart, check /health.
# If the check fails it goes back to the previous commit and restarts. A database migration is NOT
# undone by the rollback: write migrations so the old code still works with them.
set -euo pipefail

APP_USER=yourtutor
APP_DIR=/srv/yourtutor
VENV="$APP_DIR/venv"
BRANCH="${DEPLOY_BRANCH:-main}"
# Optional: the exact commit to deploy (the GitHub deploy workflow passes the commit ci passed on).
# It must be a full 40-character id already on $BRANCH. Unset = the old behaviour (latest $BRANCH).
TARGET_SHA="${DEPLOY_SHA:-}"
as_app() { runuser -u "$APP_USER" -- "$@"; }
step() { echo; echo "==> $*"; }

[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
cd "$APP_DIR"

# One update at a time: a second run waits (up to 25 minutes) for the first to finish.
exec 9>/run/yourtutor-update.lock
flock -w 1500 9 || { echo "another update is still running" >&2; exit 1; }

healthy() {
  for _ in $(seq 1 20); do
    curl -fsS -m 3 http://127.0.0.1:8000/health >/dev/null 2>&1 && return 0
    sleep 3
  done
  return 1
}

# Each step ends with "|| return 1": "set -e" is off inside a function that is called from "||".
install_and_restart() {
  as_app uv pip install --python "$VENV/bin/python" -r "$APP_DIR/apps/api/requirements.txt" || return 1
  as_app bash -c "set -a; . '$APP_DIR/.env'; set +a; cd '$APP_DIR/apps/api' && PYTHONPATH=. '$VENV/bin/python' -m alembic upgrade head" || return 1
  bash "$APP_DIR/deploy/build-web.sh" || return 1
  systemctl restart yourtutor-api || return 1
  if systemctl is-enabled --quiet yourtutor-worker 2>/dev/null; then systemctl restart yourtutor-worker || return 1; fi
  systemctl restart yourtutor-web || return 1
}

PREVIOUS=$(as_app git rev-parse HEAD)
step "pull $BRANCH ${TARGET_SHA:+at ${TARGET_SHA:0:8} }(was ${PREVIOUS:0:8})"
as_app git fetch origin "$BRANCH"
if [ -n "$TARGET_SHA" ]; then
  [[ "$TARGET_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "DEPLOY_SHA must be a full 40-character commit id" >&2; exit 1; }
  as_app git cat-file -e "$TARGET_SHA^{commit}" 2>/dev/null \
    && as_app git merge-base --is-ancestor "$TARGET_SHA" "origin/$BRANCH" \
    || { echo "DEPLOY_SHA ${TARGET_SHA:0:8} is not on origin/$BRANCH: refusing" >&2; exit 1; }
  # If the server is already at or past this commit (an older ci run finished late), this is a no-op.
  as_app git merge --ff-only "$TARGET_SHA"
else
  as_app git merge --ff-only "origin/$BRANCH"
fi
NOW=$(as_app git rev-parse HEAD)
if [ "$NOW" = "$PREVIOUS" ]; then echo "already up to date"; exit 0; fi

rollback() {
  echo "FAILED ($1): going back to ${PREVIOUS:0:8}" >&2
  as_app git reset --hard "$PREVIOUS"
  install_and_restart || true
  healthy && echo "rolled back and healthy" >&2
  exit 1
}

step "install, migrate, build, restart"
install_and_restart || rollback "a step failed"

step "check"
if healthy; then
  echo "OK: now at ${NOW:0:8}"
else
  rollback "health check"
fi
