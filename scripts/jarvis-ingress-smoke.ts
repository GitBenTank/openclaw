#!/usr/bin/env -S node --import tsx
/**
 * Smoke test: OpenClaw → Jarvis HUD signed ingress.
 * Run: pnpm jarvis:smoke
 */

import { submitSignedJarvisIngress } from "../src/integrations/jarvis/signed-submit.js";

const BASE = process.env.JARVIS_BASE_URL ?? "http://localhost:3000";
const SECRET = process.env.JARVIS_INGRESS_OPENCLAW_SECRET;

async function main() {
  if (!SECRET || SECRET.length < 32) {
    console.error("JARVIS_INGRESS_OPENCLAW_SECRET required (min 32 chars)");
    process.exit(1);
  }

  const body = {
    kind: "system.note",
    title: "OpenClaw smoke test",
    summary: "Created by pnpm jarvis:smoke",
    payload: { note: "Smoke test from OpenClaw jarvis:smoke" },
    source: { connector: "openclaw" },
  };

  const res = await submitSignedJarvisIngress({ baseUrl: BASE, secret: SECRET, body });

  const j = res.json;

  if (res.ok && j && j.ok === true) {
    console.log("ok: true");
    console.log("baseUrl:", BASE);
    console.log("id:", j.id ?? "(none)");
    console.log("traceId:", j.traceId ?? "(none)");
    console.log("status:", j.status ?? "(none)");
    return;
  }

  console.error("jarvis:smoke failed:", res.status, j?.error ?? res.text.slice(0, 200));
  if (res.status === 401) {
    console.error("→ Check signature (secret, timestamp, body)");
  } else if (res.status === 403) {
    console.error(
      "→ Check Jarvis env: JARVIS_INGRESS_OPENCLAW_ENABLED, JARVIS_INGRESS_OPENCLAW_SECRET, JARVIS_INGRESS_ALLOWLIST_CONNECTORS",
    );
  } else if (res.status === 429) {
    console.error("→ Rate limit exceeded. Wait and retry.");
  }
  process.exit(1);
}

main().catch((err: Error) => {
  console.error("Error:", err.message);
  process.exit(1);
});
