#!/usr/bin/env bash
# Starts the real service with an empty database and syncs two desktop databases through it.
set -euo pipefail
cd "$(dirname "$0")/.."
dir=$(mktemp -d)
export VOICEFLOW_DATABASE_URL="sqlite:///$dir/cloud.db" VOICEFLOW_PORT="${PORT:-8126}" VOICEFLOW_ENV=development
(cd services && uv run -q voiceflow-admin migrate)
(cd services && exec uv run -q python -m voiceflow_api) >"$dir/log" 2>&1 &
trap 'kill %1 2>/dev/null; wait 2>/dev/null; rm -rf "$dir"' EXIT
for _ in $(seq 60); do curl -sf "http://127.0.0.1:$VOICEFLOW_PORT/api/v1/health" >/dev/null && break; sleep 0.5; done
VF_CLOUD_URL="http://127.0.0.1:$VOICEFLOW_PORT" cargo test -p vf-core --test cloud -- --ignored || { tail -20 "$dir/log"; exit 1; }
