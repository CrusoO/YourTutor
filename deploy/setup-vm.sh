#!/usr/bin/env bash
# One-time setup of the single VM (Ubuntu 22.04 or 24.04, ARM aarch64): the tools the API, the
# video worker and the engine need. Run as root: sudo ./deploy/setup-vm.sh. Safe to run again.
# NOT TESTED on a real VM: run it step by step the first time and read what each step prints.
#
# Before running, put the code on the VM (private repositories need your own credentials):
#   /srv/yourtutor        this repository
# Video is OFF by default (the engine is on hold for go-live). To set up the video worker too, put the
# engine at /srv/EduVideoEngine (a COMMITTED version, not uncommitted work from a PC) and run
#   sudo WITH_VIDEO=1 ./deploy/setup-vm.sh
# After it finishes it prints the remaining manual steps. It starts no service: the settings file
# must exist first.
set -euo pipefail

APP_USER=yourtutor
APP_DIR=/srv/yourtutor
ENGINE_DIR=/srv/EduVideoEngine
WITH_VIDEO="${WITH_VIDEO:-0}"
VENV="$APP_DIR/venv"

step() { echo; echo "==> $*"; }
as_app() { runuser -u "$APP_USER" -- "$@"; }

[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
[ "$(uname -m)" = "aarch64" ] || echo "warning: expected aarch64 (ARM), found $(uname -m)" >&2
[ -d "$APP_DIR/apps/api" ] || { echo "missing $APP_DIR (clone this repository there first)" >&2; exit 1; }
if [ "$WITH_VIDEO" = "1" ]; then
  [ -d "$ENGINE_DIR" ] || { echo "missing $ENGINE_DIR (put the engine there first)" >&2; exit 1; }
fi

step "base packages"
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl gnupg git unzip build-essential
install -d -m 0755 /etc/apt/keyrings

step "service user"
id "$APP_USER" >/dev/null 2>&1 || \
  useradd --system --create-home --home-dir "/home/$APP_USER" --shell /usr/sbin/nologin "$APP_USER"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
[ -d "$ENGINE_DIR" ] && chown -R "$APP_USER:$APP_USER" "$ENGINE_DIR"
install -d -o "$APP_USER" -g "$APP_USER" -m 0700 "$APP_DIR/backups"

step "Node 22 and pnpm (corepack)"
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
    >/etc/apt/sources.list.d/nodesource.list
  apt-get update
  apt-get install -y nodejs
fi
corepack enable

step "PostgreSQL 16 client (pg_dump must match the Neon server's major version)"
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor --yes -o /etc/apt/keyrings/postgresql.gpg
echo "deb [signed-by=/etc/apt/keyrings/postgresql.gpg] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" \
  >/etc/apt/sources.list.d/pgdg.list
apt-get update
apt-get install -y postgresql-client-16

step "AWS CLI (talks to Cloudflare R2 for backups)"
if ! command -v aws >/dev/null; then
  curl -fsSL https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip -o /tmp/awscliv2.zip
  unzip -q -o /tmp/awscliv2.zip -d /tmp
  /tmp/aws/install --update
  rm -rf /tmp/aws /tmp/awscliv2.zip
fi

step "cloudflared (the tunnel to api.askbrownie.com)"
if ! command -v cloudflared >/dev/null; then
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" \
    >/etc/apt/sources.list.d/cloudflared.list
  apt-get update
  apt-get install -y cloudflared
fi

step "Python 3.12 environment (uv fetches 3.12; Ubuntu 22.04 only has 3.10)"
if ! command -v uv >/dev/null; then
  curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/usr/local/bin INSTALLER_NO_MODIFY_PATH=1 sh
fi
[ -x "$VENV/bin/python" ] || as_app uv venv --python 3.12 "$VENV"
as_app uv pip install --python "$VENV/bin/python" -r "$APP_DIR/apps/api/requirements.txt"
if [ "$WITH_VIDEO" = "1" ]; then
  # Voice packages the engine runs through EVE_PYTHON (the worker unit points it at this environment).
  as_app uv pip install --python "$VENV/bin/python" kokoro-onnx onnxruntime soundfile
fi

if [ "$WITH_VIDEO" = "1" ]; then
  step "engine: dependencies and the headless browser"
  as_app bash -c "cd '$ENGINE_DIR' && pnpm install --frozen-lockfile"
  # The browser's system libraries need root (apt); the browser itself is installed as the service user.
  (cd "$ENGINE_DIR" && pnpm exec playwright install-deps chromium)
  as_app bash -c "cd '$ENGINE_DIR' && pnpm exec playwright install chromium"
else
  step "engine: skipped (video is off; set WITH_VIDEO=1 to install it)"
fi

step "systemd units"
install -m 0644 "$APP_DIR"/deploy/systemd/yourtutor-*.service "$APP_DIR"/deploy/systemd/yourtutor-*.timer /etc/systemd/system/
systemctl daemon-reload

if [ "$WITH_VIDEO" = "1" ]; then
cat <<NEXT

Done (video worker included). Still to do by hand (nothing is started yet):
 1. Voice model files: copy tools/kokoro from your PC so the files (and their hashes) are identical,
    to $ENGINE_DIR/tools, then chown -R $APP_USER:$APP_USER $ENGINE_DIR/tools.
    Piper is not set up here: its default voice is development-only (engine ADR 0013).
 2. Settings: copy deploy/api.env.example to $APP_DIR/.env and deploy/backup.env.example to
    $APP_DIR/backup.env, fill them in, then chmod 600 and chown $APP_USER both files.
 3. Smoke-test the engine as the service user BEFORE starting the worker (ARM is untested):
      sudo -u $APP_USER bash -c 'cd $ENGINE_DIR && pnpm video:job <a request.json>'
 4. Database: as $APP_USER, from $APP_DIR/apps/api with the settings exported:
      $VENV/bin/python -m alembic upgrade head && $VENV/bin/python -m app.operator check
 5. Tunnel: follow the comments in deploy/cloudflared/config.yml.example.
 6. Start: systemctl enable --now yourtutor-api yourtutor-worker yourtutor-daily.timer cloudflared
NEXT
else
cat <<NEXT

Done (video is off). Still to do by hand (nothing is started yet):
 1. Settings: copy deploy/api.env.example to $APP_DIR/.env and deploy/backup.env.example to
    $APP_DIR/backup.env, fill them in (keep VIDEO_JOBS_ENABLED=false), then chmod 600 and chown
    $APP_USER both files.
 2. Database: as $APP_USER, from $APP_DIR/apps/api with the settings exported:
      $VENV/bin/python -m alembic upgrade head && $VENV/bin/python -m app.operator check
 3. Tunnel: follow the comments in deploy/cloudflared/config.yml.example.
 4. Start: systemctl enable --now yourtutor-api yourtutor-daily.timer cloudflared
    (do NOT enable yourtutor-worker: there is no video worker on this server)
NEXT
fi
