/**
 * Jarvis HUD ingress client. Signs and POSTs proposals to Jarvis.
 * See jarvis-hud docs/security/openclaw-ingress-signing.md
 */

import { createHmac, randomUUID } from "node:crypto";

const DEFAULT_BASE_URL = "http://127.0.0.1:3001";

function getBaseUrl(): string {
  const u = process.env.JARVIS_BASE_URL?.trim();
  return u || DEFAULT_BASE_URL;
}

function getSecret(): string | null {
  const s = process.env.JARVIS_INGRESS_OPENCLAW_SECRET?.trim();
  return s && s.length >= 32 ? s : null;
}

/** Sign message = ${timestamp}.${nonce}.${rawBody}, return hex HMAC-SHA256 */
export function signBody(
  params: { timestamp: string; nonce: string; rawBody: string },
  secret: string,
): string {
  const message = `${params.timestamp}.${params.nonce}.${params.rawBody}`;
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export type JarvisIngressInput = {
  kind:
    | "system.note"
    | "code.diff"
    | "code.apply"
    | "content.publish"
    | "youtube.package"
    | "reflection.note";
  title: string;
  summary: string;
  payload?: Record<string, unknown>;
};

export type JarvisIngressResult = {
  ok: boolean;
  id?: string;
  traceId?: string;
  status?: string;
};

/** GET /api/config, require ingressOpenclawEnabled and openclawAllowed */
export async function preflightJarvis(): Promise<{
  ingressOpenclawEnabled: boolean;
  openclawAllowed: boolean;
  serverTime?: string;
}> {
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/api/config`);
  if (!res.ok) {
    throw new Error(
      `Jarvis ingress disabled or connector not allowlisted (restart Jarvis with ingress env vars)`,
    );
  }
  const cfg = (await res.json()) as {
    ingressOpenclawEnabled?: boolean;
    openclawAllowed?: boolean;
    serverTime?: string;
  };
  if (cfg.ingressOpenclawEnabled !== true || cfg.openclawAllowed !== true) {
    throw new Error(
      `Jarvis ingress disabled or connector not allowlisted (restart Jarvis with ingress env vars)`,
    );
  }
  return {
    ingressOpenclawEnabled: true,
    openclawAllowed: true,
    serverTime: cfg.serverTime,
  };
}

/** POST signed proposal to Jarvis ingress. Never logs secrets or bodies. */
export async function postJarvisIngress(input: JarvisIngressInput): Promise<JarvisIngressResult> {
  const secret = getSecret();
  if (!secret) {
    throw new Error("JARVIS_INGRESS_OPENCLAW_SECRET required (min 32 chars)");
  }

  const body = {
    kind: input.kind,
    title: input.title,
    summary: input.summary,
    payload: input.payload ?? {},
    source: { connector: "openclaw" as const },
  };

  const rawBody = JSON.stringify(body);
  const timestamp = Date.now().toString();
  const nonce = randomUUID();
  const signature = signBody({ timestamp, nonce, rawBody }, secret);

  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/api/ingress/openclaw`, {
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
  let json: {
    ok?: boolean;
    id?: string;
    traceId?: string;
    status?: string;
    error?: string;
  } | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // ignore
  }

  if (res.ok && json?.ok === true) {
    return { ok: true, id: json.id, traceId: json.traceId, status: json.status };
  }

  const status = res.status;
  if (status === 400) {
    throw new Error("Jarvis ingress rejected request (bad request)");
  }
  if (status === 401) {
    throw new Error("Jarvis ingress signature/timestamp invalid (check secret + clock)");
  }
  if (status === 403) {
    throw new Error(
      "Jarvis ingress disabled or connector not allowlisted (restart Jarvis with ingress env vars)",
    );
  }
  if (status === 409) {
    throw new Error("Jarvis ingress nonce replay (retry with new nonce)");
  }
  if (status === 429) {
    throw new Error("Jarvis ingress rate limited (retry later)");
  }
  throw new Error(`Jarvis ingress failed (${status})`);
}
