# Jarvis HUD integration

OpenClaw can **propose** work to Jarvis HUD (your local or hosted instance). Jarvis remains the **approval and execution** boundary; OpenClaw does not execute proposals.

## URL and env source of truth

- **Signed path** (`pnpm jarvis:smoke`, auto-submit after embedded runs): set **`JARVIS_BASE_URL`** to the URL that actually serves Jarvis (no trailing slash). OpenClaw’s default is `http://localhost:3000`; many local HUD dev setups use **`http://localhost:3001`** or another port—if requests fail or hit the wrong process, fix this first.
- **`JARVIS_INGRESS_OPENCLAW_SECRET`** must be the **same shared secret** Jarvis HUD uses for OpenClaw ingress (for example the value in `jarvis-hud` `.env` or `.env.local`). It is **not** an OpenAI key or other provider API key. Length must be **≥ 32 characters** (a 64-hex value is common). Export it in the shell that runs OpenClaw or `source` a local-only env file—do not commit it.
- **Header-secret demo** (`pnpm jarvis:demo`): uses **`JARVIS_HUD_BASE_URL`** (default `http://localhost:3000`). That variable does **not** affect smoke or auto-submit.

`localhost` and `127.0.0.1` are the same machine; pick one style in your own `.env` for clarity. OpenClaw defaults use `localhost` for Jarvis URLs.

### Where the gateway sees env

`JARVIS_BASE_URL`, `JARVIS_INGRESS_OPENCLAW_SECRET`, and `OPENCLAW_JARVIS_AUTO_SUBMIT` must be set in the **environment of the process that runs the gateway** (the shell you start it from, a **launchd** plist `EnvironmentVariables`, **Docker** `environment:`, etc.). A file under `~/.openclaw/.env` is only useful if your install actually loads it when starting the gateway.

If you use a separate state directory (e.g. **`~/.openclaw-dev`** with `--profile dev`), confirm variables are exported **before** `openclaw gateway` (or equivalent) for that profile—do not assume they are inherited from another profile or from Jarvis HUD’s `.env.local`.

## Signed ingress (recommended)

Used by `pnpm jarvis:smoke` and automatic submission after embedded agent runs.

| Variable                         | Purpose                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `JARVIS_BASE_URL`                | Base URL (default `http://localhost:3000`)                                        |
| `JARVIS_INGRESS_OPENCLAW_SECRET` | Shared secret for HMAC signing (min 32 characters)                                |
| `OPENCLAW_JARVIS_AUTO_SUBMIT`    | Set to `1` to POST proposals when the assistant reply is JSON with a `kind` field |

When `OPENCLAW_JARVIS_AUTO_SUBMIT=1`, the embedded runner inspects the **last user-facing** reply payload. If it parses as a JSON **object** with a non-empty `kind`, it is normalized and sent to `/api/ingress/openclaw` with the same HMAC headers as the smoke test. Plain text replies are never submitted. Failures are logged and do not fail the agent run.

Default metadata on the outbound body (overridable by fields in the JSON): `agent` (from configured agent id or `alfred`), `builder` (`forge` for build-oriented kinds such as `code.diff`, otherwise `openclaw`), `provider` and `model` from the run when available.

### Chat UI vs strict JSON (common confusion)

The webchat / embedded agent is still a **general assistant** with tools unless you steer it. It may **ask clarifying questions** or **use tools** before emitting text; that is not overridden by workspace markdown alone.

- **Unsupported env vars:** `OPENCLAW_FORCE_RAW_OUTPUT` and `OPENCLAW_DISABLE_TOOLS` are **not** read by OpenClaw (no effect if set). Do not rely on them.
- **What actually helps:** Strong workspace rules (e.g. AGENTS.md), explicit user prompts (“return exactly one JSON object and nothing else”), the **`jarvis_propose_system_note`** tool (structured fields → signed POST without free-form JSON in chat), **`pnpm jarvis:smoke`** / **`pnpm jarvis:submit`** from a shell, and **`OPENCLAW_JARVIS_AUTO_SUBMIT=1`** so a **JSON-only** final assistant message is posted automatically.
- **Provider errors:** “API rate limit reached” comes from the **model API**, not Jarvis; wait for the limit window or reduce traffic.

## Header-secret demo (`pnpm jarvis:demo`)

Some Jarvis setups accept `x-jarvis-ingress-secret` instead of HMAC. Script: `scripts/send-jarvis-demo.ts`.

| Variable                | Default                                             |
| ----------------------- | --------------------------------------------------- |
| `JARVIS_HUD_BASE_URL`   | `http://localhost:3000`                             |
| `JARVIS_INGRESS_SECRET` | (dev placeholder in script; override in production) |

## Commands

- `pnpm jarvis:smoke` — signed `system.note` probe
- `pnpm jarvis:demo` — header-secret `code.diff` demo body

From **jarvis-hud** (same HMAC contract), you can also run **`pnpm jarvis:submit --file path/to.json`** with **`JARVIS_BASE_URL`** / **`JARVIS_INGRESS_OPENCLAW_SECRET`** set—useful when OpenClaw is not running.

## Manual push (signed, from repo root)

Use this when you want to POST one proposal without starting the gateway. Set **`JARVIS_BASE_URL`** and **`JARVIS_INGRESS_OPENCLAW_SECRET`** to match your Jarvis HUD before running.

**Success:** HTTP **200**, response JSON includes **`"ok": true`**, exit code **0**. **401:** wrong or missing secret / clock skew. **403:** ingress disabled or allowlist. **400:** body validation.

```bash
cd /path/to/openclaw

export JARVIS_BASE_URL=http://localhost:3001
export JARVIS_INGRESS_OPENCLAW_SECRET='(same value as Jarvis HUD — length >= 32)'

node --import tsx -e "
import { submitProposalToJarvis } from './src/integrations/jarvis/signed-submit.ts';
const secret = process.env.JARVIS_INGRESS_OPENCLAW_SECRET?.trim() ?? '';
const baseUrl = (process.env.JARVIS_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
if (secret.length < 32) {
  console.error('JARVIS_INGRESS_OPENCLAW_SECRET must be set and length >= 32');
  process.exit(1);
}
const body = {
  kind: 'system.note',
  title: 'Auto-submit active',
  summary: 'Automatic OpenClaw submission path is active.',
  source: { connector: 'openclaw' },
  payload: { note: 'Automatic OpenClaw submission path is active.' },
  agent: 'alfred',
  builder: 'forge',
  provider: 'openai',
  model: 'openai/gpt-4o',
};
const r = await submitProposalToJarvis({ baseUrl, secret, body });
console.log('http', r.status, r.statusText);
console.log(r.json ? JSON.stringify(r.json, null, 2) : r.text);
process.exit(r.ok && r.json && r.json.ok === true ? 0 : 1);
"
```

Shared implementation lives under `src/integrations/jarvis/`: `maybe-auto-submit.ts` (orchestration), `normalize-proposal.ts` (flat body + defaults), `signed-submit.ts` (`submitProposalToJarvis` — HMAC POST), and `client.ts` for the header demo only.
