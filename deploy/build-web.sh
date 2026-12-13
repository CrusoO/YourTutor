#!/usr/bin/env bash
# Build the Brownie website on the VM (Next.js). Run as root: sudo ./deploy/build-web.sh
# Needs about 3 GB of free memory while it builds: use a t4g.medium (4 GiB) or bigger.
# NEXT_PUBLIC_* values are compiled into the browser files, so change one and run this again.
# First release: the AI features are OFF (no model, no live voice, no conversation, no listening).
# Turn one on by changing it here, rebuilding, and only after the API's own switch and spend caps are set.
# NEXT_PUBLIC_PILOT_KEY is deliberately never set: pilot enrolment stays off.
set -euo pipefail

APP_USER=yourtutor
WEB_DIR=/srv/yourtutor/apps/web

[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
[ -d "$WEB_DIR" ] || { echo "missing $WEB_DIR" >&2; exit 1; }
mem_kb=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
[ "$mem_kb" -ge 3500000 ] || echo "warning: under 4 GiB of memory; the build may be killed. Use a t4g.medium." >&2

chown -R "$APP_USER:$APP_USER" /srv/yourtutor
runuser -u "$APP_USER" -- env \
  NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-https://api.askbrownie.com}" \
  NEXT_PUBLIC_JARVIS_ENABLED="${NEXT_PUBLIC_JARVIS_ENABLED:-true}" \
  NEXT_PUBLIC_JARVIS_VOICE="${NEXT_PUBLIC_JARVIS_VOICE:-true}" \
  NEXT_PUBLIC_JARVIS_LISTEN="${NEXT_PUBLIC_JARVIS_LISTEN:-false}" \
  NEXT_PUBLIC_JARVIS_MODEL="${NEXT_PUBLIC_JARVIS_MODEL:-false}" \
  NEXT_PUBLIC_JARVIS_CONVERSE="${NEXT_PUBLIC_JARVIS_CONVERSE:-false}" \
  NEXT_PUBLIC_LIVE_VOICE="${NEXT_PUBLIC_LIVE_VOICE:-0}" \
  NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS="${NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS:-0}" \
  NEXT_PUBLIC_DEV_TOOLS=false \
  NEXT_PUBLIC_SKIP_LOGIN=false \
  NEXT_TELEMETRY_DISABLED=1 \
  NODE_OPTIONS=--max-old-space-size=3072 \
  bash -c "cd '$WEB_DIR' && npm ci && npm run build"

install -m 0644 /srv/yourtutor/deploy/systemd/yourtutor-web.service /etc/systemd/system/
systemctl daemon-reload
echo "Built. Start it with: systemctl enable --now yourtutor-web"
echo "Then test:            curl -I http://127.0.0.1:3000/"
