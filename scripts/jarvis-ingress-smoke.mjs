#!/usr/bin/env node
/**
 * Smoke test: OpenClaw → Jarvis HUD ingress.
 * Run with: pnpm jarvis:smoke
 * Requires: JARVIS_INGRESS_OPENCLAW_SECRET (min 32 chars)
 *           Jarvis running with ingress enabled on JARVIS_BASE_URL
 */

import { createHmac, randomUUID } from "node:crypto";

const BASE = process.env.JARVIS_BASE_URL ?? "http://127.0.0.1:3001";
const SECRET = process.env.JARVIS_INGRESS_OPENCLAW_SECRET;

function sign(secret, timestamp, nonce, rawBody) {
  const message = `${timestamp}.${nonce}.${rawBody}`;
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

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

  const rawBody = JSON.stringify(body);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = sign(SECRET, timestamp, nonce, rawBody);

  const message = `${timestamp}.${nonce}.${rawBody}`;
  if (process.env.JARVIS_DEBUG === "1") {
    console.error("[debug] secretLen:", SECRET.length);
    console.error("[debug] timestamp:", timestamp);
    console.error("[debug] nonce:", nonce);
    console.error("[debug] rawBodyLen:", rawBody.length);
    console.error("[debug] messageLen:", message.length);
    console.error("[debug] sig:", signature.slice(0, 8) + "..." + signature.slice(-8));
  }

  const res = await fetch(`${BASE}/api/ingress/openclaw`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Jarvis-Timestamp": timestamp,
      "X-Jarvis-Nonce": nonce,
      "X-Jarvis-Signature": signature,
    },
    body: rawBody,
  });

  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (res.ok && json?.ok === true) {
    console.log("ok: true");
    console.log("baseUrl:", BASE);
    console.log("id:", json.id ?? "(none)");
    console.log("traceId:", json.traceId ?? "(none)");
    console.log("status:", json.status ?? "(none)");
    return;
  }

  console.error("jarvis:smoke failed:", res.status, json?.error ?? text.slice(0, 200));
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

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
