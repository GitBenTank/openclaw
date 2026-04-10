#!/usr/bin/env bash
set -euo pipefail
set -a

DEMO_SECRET="openclaw-jarvis-demo-secret-minimum-32chars"

JARVIS_BASE_URL="http://127.0.0.1:3001"
JARVIS_INGRESS_OPENCLAW_SECRET="$DEMO_SECRET"
JARVIS_DEBUG="${JARVIS_DEBUG:-0}"

set +a

echo "[demo-env] OpenClaw loaded"
echo "[demo-env] JARVIS_BASE_URL=$JARVIS_BASE_URL"
echo "[demo-env] secretLen=${#DEMO_SECRET}"
echo "[demo-env] JARVIS_DEBUG=$JARVIS_DEBUG"
