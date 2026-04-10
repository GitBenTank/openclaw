# Jarvis HUD integration

OpenClaw can **propose** work to Jarvis HUD (your local or hosted instance). Jarvis remains the **approval and execution** boundary; OpenClaw does not execute proposals.

## URL and env source of truth

- **Signed path** (`pnpm jarvis:smoke`, auto-submit after embedded runs): set **`JARVIS_BASE_URL`**. Default in OpenClaw is `http://localhost:3000`. If Jarvis listens on another host or port (for example `3001`), export `JARVIS_BASE_URL` to match—otherwise requests miss the server.
- **Header-secret demo** (`pnpm jarvis:demo`): uses **`JARVIS_HUD_BASE_URL`** (same default `http://localhost:3000`). That variable does **not** affect smoke or auto-submit.

`localhost` and `127.0.0.1` are the same machine; pick one style in your own `.env` for clarity. OpenClaw defaults use `localhost` for Jarvis URLs.

## Signed ingress (recommended)

Used by `pnpm jarvis:smoke` and automatic submission after embedded agent runs.

| Variable                         | Purpose                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `JARVIS_BASE_URL`                | Base URL (default `http://localhost:3000`)                                        |
| `JARVIS_INGRESS_OPENCLAW_SECRET` | Shared secret for HMAC signing (min 32 characters)                                |
| `OPENCLAW_JARVIS_AUTO_SUBMIT`    | Set to `1` to POST proposals when the assistant reply is JSON with a `kind` field |

When `OPENCLAW_JARVIS_AUTO_SUBMIT=1`, the embedded runner inspects the **last user-facing** reply payload. If it parses as a JSON **object** with a non-empty `kind`, it is normalized and sent to `/api/ingress/openclaw` with the same HMAC headers as the smoke test. Plain text replies are never submitted. Failures are logged and do not fail the agent run.

Default metadata on the outbound body (overridable by fields in the JSON): `agent` (from configured agent id or `alfred`), `builder` (`forge` for build-oriented kinds such as `code.diff`, otherwise `openclaw`), `provider` and `model` from the run when available.

## Header-secret demo (`pnpm jarvis:demo`)

Some Jarvis setups accept `x-jarvis-ingress-secret` instead of HMAC. Script: `scripts/send-jarvis-demo.ts`.

| Variable                | Default                                             |
| ----------------------- | --------------------------------------------------- |
| `JARVIS_HUD_BASE_URL`   | `http://localhost:3000`                             |
| `JARVIS_INGRESS_SECRET` | (dev placeholder in script; override in production) |

## Commands

- `pnpm jarvis:smoke` — signed `system.note` probe
- `pnpm jarvis:demo` — header-secret `code.diff` demo body

Shared implementation lives under `src/integrations/jarvis/`: `maybe-auto-submit.ts` (orchestration), `normalize-proposal.ts` (flat body + defaults), `signed-submit.ts` (`submitProposalToJarvis` — HMAC POST), and `client.ts` for the header demo only.
