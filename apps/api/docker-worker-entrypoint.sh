#!/bin/sh
# Install the engine's packages inside the container the first time, then start the worker.
# A stable exit message is printed when the engine folder is missing, so the cause is visible.
set -eu
if [ ! -f "${ENGINE_DIR}/package.json" ]; then
  echo "worker: no engine at ${ENGINE_DIR}. Mount it (ENGINE_HOST_DIR in docker-compose.yml)." >&2
  exit 1
fi
if [ ! -d "${ENGINE_DIR}/node_modules/.pnpm" ]; then
  echo "worker: installing engine packages (first start only)..." >&2
  (cd "${ENGINE_DIR}" && pnpm install --frozen-lockfile)
fi
exec "$@"
