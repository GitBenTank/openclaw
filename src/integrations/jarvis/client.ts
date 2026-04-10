/**
 * Header-secret Jarvis HUD ingress (demo / alternate Jarvis configs).
 * Production-style signed ingress uses {@link submitSignedJarvisIngress} in `signed-submit.ts`.
 */

export const DEFAULT_JARVIS_HUD_BASE_URL = "http://localhost:3000";
export const DEFAULT_JARVIS_INGRESS_SECRET = "dev-openclaw-secret-1234567890123456";

export type JarvisCodeDiffPayload = {
  title: string;
  code: string;
};

export type JarvisOpenclawIngressBody = {
  kind: "code.diff";
  title: string;
  summary: string;
  source: { connector: "openclaw" };
  payload: JarvisCodeDiffPayload;
};

export type SendJarvisOpenclawIngressOptions = {
  baseUrl?: string;
  secret?: string;
  body: JarvisOpenclawIngressBody;
};

function trimTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, "");
}

function resolveBaseUrl(explicit?: string): string {
  const raw = explicit ?? process.env.JARVIS_HUD_BASE_URL ?? DEFAULT_JARVIS_HUD_BASE_URL;
  return trimTrailingSlashes(raw.trim());
}

function resolveSecret(explicit?: string): string {
  return explicit ?? process.env.JARVIS_INGRESS_SECRET ?? DEFAULT_JARVIS_INGRESS_SECRET;
}

export async function sendJarvisOpenclawIngress(
  options: SendJarvisOpenclawIngressOptions,
): Promise<Response> {
  const baseUrl = resolveBaseUrl(options.baseUrl);
  const secret = resolveSecret(options.secret);
  const url = `${baseUrl}/api/ingress/openclaw`;

  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-jarvis-ingress-secret": secret,
    },
    body: JSON.stringify(options.body),
  });
}

export function buildDemoCodeDiffBody(): JarvisOpenclawIngressBody {
  const payloadTitle = "OpenClaw demo: add logging";
  return {
    kind: "code.diff",
    title: payloadTitle,
    summary: "Demo code.diff proposal from OpenClaw (pnpm jarvis:demo).",
    source: { connector: "openclaw" },
    payload: {
      title: payloadTitle,
      code: 'console.log("hello from openclaw agent");',
    },
  };
}
