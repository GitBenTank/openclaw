# Jarvis HUD (plugin)

Propose actions to Jarvis HUD control plane. OpenClaw can **propose**; Jarvis is the approval gate. No auto-execution.

## Enable

Add to plugins config:

```json
{
  "plugins": {
    "entries": {
      "jarvis-hud": { "enabled": true }
    }
  }
}
```

## Env vars

- `JARVIS_BASE_URL` — default `http://127.0.0.1:3001`
- `JARVIS_INGRESS_OPENCLAW_SECRET` — required, min 32 chars (must match Jarvis)
- `JARVIS_PREFLIGHT` — optional, default `true` (GET /api/config before POST)

## Smoke test

From OpenClaw root:

```bash
JARVIS_BASE_URL="http://127.0.0.1:3001" \
JARVIS_INGRESS_OPENCLAW_SECRET="your-32-char-secret" \
pnpm jarvis:smoke
```

Jarvis must be running with ingress enabled and same secret.
