import { createHmac, randomUUID } from "node:crypto";

export function signJarvisOpenclawBody(
  secret: string,
  rawBody: string,
): {
  timestamp: string;
  nonce: string;
  signature: string;
} {
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${nonce}.${rawBody}`, "utf8")
    .digest("hex");
  return { timestamp, nonce, signature };
}

export type SubmitSignedJarvisIngressParams = {
  baseUrl: string;
  secret: string;
  /** Plain object; serialized with JSON.stringify (stable key order not guaranteed). */
  body: Record<string, unknown>;
  fetchImpl?: typeof fetch;
};

export type SubmitSignedJarvisIngressResult = {
  ok: boolean;
  status: number;
  statusText: string;
  json: Record<string, unknown> | null;
  text: string;
};

/**
 * POST to Jarvis `/api/ingress/openclaw` with HMAC headers (same contract as `pnpm jarvis:smoke`).
 */
export async function submitSignedJarvisIngress(
  params: SubmitSignedJarvisIngressParams,
): Promise<SubmitSignedJarvisIngressResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  const trimmedBase = params.baseUrl.replace(/\/+$/, "");
  const rawBody = JSON.stringify(params.body);
  const { timestamp, nonce, signature } = signJarvisOpenclawBody(params.secret, rawBody);

  const res = await fetchFn(`${trimmedBase}/api/ingress/openclaw`, {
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
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }

  return {
    ok: res.ok,
    status: res.status,
    statusText: res.statusText,
    json,
    text,
  };
}
