#!/usr/bin/env -S node --import tsx
/**
 * Investor demo: send one governed code.diff proposal to Jarvis HUD.
 *
 * Run: pnpm jarvis:demo
 * Env: JARVIS_HUD_BASE_URL (default http://localhost:3000)
 *      JARVIS_INGRESS_SECRET (default dev-openclaw-secret-1234567890123456)
 */

import {
  buildDemoCodeDiffBody,
  sendJarvisOpenclawIngress,
} from "../src/integrations/jarvis/client.js";

async function main() {
  const body = buildDemoCodeDiffBody();
  const res = await sendJarvisOpenclawIngress({ body });
  const text = await res.text();

  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (res.ok) {
    console.log("status:", res.status);
    console.log("response:", parsed !== null ? JSON.stringify(parsed, null, 2) : text || "(empty)");
    return;
  }

  console.error("request failed");
  console.error("status:", res.status, res.statusText);
  console.error("url:", res.url);
  console.error(
    "body:",
    parsed !== null ? JSON.stringify(parsed, null, 2) : text || "(empty or non-JSON)",
  );
  process.exit(1);
}

main().catch((err: Error) => {
  console.error("error:", err.message);
  process.exit(1);
});
