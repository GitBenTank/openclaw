import { createSubsystemLogger } from "../../logging/subsystem.js";
import {
  normalizeProposalForJarvisIngress,
  tryParseJsonObjectFromAssistantText,
} from "./normalize-proposal.js";
import { submitProposalToJarvis, type SubmitProposalToJarvisResult } from "./signed-submit.js";

const log = createSubsystemLogger("jarvis");

/** Single-line preview for logs; never log full assistant output. */
function previewForLog(raw: string, maxChars = 120): string {
  const one = raw.replace(/\s+/g, " ").trim();
  if (one.length <= maxChars) {
    return one;
  }
  return `${one.slice(0, maxChars)}…`;
}

export type EmbeddedPayloadSlice = {
  text?: string;
  isError?: boolean;
  isReasoning?: boolean;
};

export type JarvisAutoSubmitAgentMeta = {
  provider?: string;
  model?: string;
};

export type JarvisAutoSubmitResult = {
  submitted: boolean;
  status?: string;
  id?: string;
  traceId?: string;
  error?: string;
};

function isAutoSubmitEnabled(): boolean {
  return process.env.OPENCLAW_JARVIS_AUTO_SUBMIT === "1";
}

function resolveJarvisBaseUrl(): string {
  return (process.env.JARVIS_BASE_URL ?? "http://localhost:3000").trim();
}

function resolveJarvisSecret(): string | undefined {
  const s = process.env.JARVIS_INGRESS_OPENCLAW_SECRET?.trim();
  return s || undefined;
}

export function extractLastUserFacingPayloadText(
  payloads: EmbeddedPayloadSlice[],
): string | undefined {
  for (let i = payloads.length - 1; i >= 0; i -= 1) {
    const p = payloads[i];
    const t = p?.text?.trim();
    if (!t) {
      continue;
    }
    if (p.isError || p.isReasoning) {
      continue;
    }
    return t;
  }
  return undefined;
}

function resolveModelRef(meta: JarvisAutoSubmitAgentMeta): string {
  const p = meta.provider?.trim() || "openai";
  const m = meta.model?.trim() || "gpt-4o";
  if (m.includes("/")) {
    return m;
  }
  return `${p}/${m}`;
}

function mapProposalSubmitToAutoSubmitResult(
  res: SubmitProposalToJarvisResult,
): JarvisAutoSubmitResult {
  const j = res.json;
  const okIngress = Boolean(res.ok && j?.ok === true);

  if (okIngress && j) {
    const id = typeof j.id === "string" ? j.id : undefined;
    const traceId = typeof j.traceId === "string" ? j.traceId : undefined;
    const status = typeof j.status === "string" ? j.status : undefined;
    log.info(
      `[jarvis] auto-submit success id=${id ?? "(none)"} traceId=${traceId ?? "(none)"} status=${status ?? "(none)"}`,
    );
    return { submitted: true, id, traceId, status };
  }

  const errMsg =
    (typeof j?.error === "string" && j.error) || res.text.slice(0, 240) || res.statusText;
  log.warn(`[jarvis] auto-submit failed reason=${errMsg} http=${res.status}`);
  return { submitted: false, error: errMsg };
}

/**
 * If the final assistant text is a JSON proposal (kind + title/summary via normalization),
 * submit to Jarvis via signed ingress. Never throws.
 */
export async function maybeSubmitJarvisProposal(params: {
  rawOutput: string;
  agentId?: string;
  agentMeta: JarvisAutoSubmitAgentMeta;
  runId: string;
  fetchImpl?: typeof fetch;
}): Promise<JarvisAutoSubmitResult> {
  if (!isAutoSubmitEnabled()) {
    return { submitted: false };
  }

  const secret = resolveJarvisSecret();
  if (!secret || secret.length < 32) {
    log.warn(
      "[jarvis] auto-submit skipped: JARVIS_INGRESS_OPENCLAW_SECRET missing or shorter than 32 chars",
    );
    return { submitted: false, error: "missing_or_short_secret" };
  }

  const parsed = tryParseJsonObjectFromAssistantText(params.rawOutput);
  if (!parsed) {
    const prev = previewForLog(params.rawOutput);
    if (prev) {
      log.warn(
        `[jarvis] skipped: non-json output (no parseable JSON object) preview=${JSON.stringify(prev)}`,
      );
    }
    return { submitted: false };
  }

  const normalized = normalizeProposalForJarvisIngress(parsed, {
    agent: params.agentId?.trim() || "alfred",
    provider: params.agentMeta.provider?.trim() || "openai",
    model: resolveModelRef(params.agentMeta),
  });

  if (!normalized) {
    log.warn(
      `[jarvis] skipped: invalid proposal shape (e.g. missing kind) preview=${JSON.stringify(previewForLog(params.rawOutput))}`,
    );
    return { submitted: false };
  }

  try {
    const res = await submitProposalToJarvis({
      baseUrl: resolveJarvisBaseUrl(),
      secret,
      body: normalized,
      fetchImpl: params.fetchImpl,
    });
    return mapProposalSubmitToAutoSubmitResult(res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.warn(`[jarvis] auto-submit failed reason=${msg}`);
    return { submitted: false, error: msg };
  }
}

/**
 * Entry from `runEmbeddedPiAgent`: last user-facing payload text → `maybeSubmitJarvisProposal`
 * (parse JSON → `normalizeProposalForJarvisIngress` → `submitProposalToJarvis`).
 */
export async function maybeSubmitJarvisProposalFromEmbeddedPayloads(params: {
  payloads: EmbeddedPayloadSlice[];
  agentId?: string;
  agentMeta: JarvisAutoSubmitAgentMeta;
  runId: string;
  fetchImpl?: typeof fetch;
}): Promise<JarvisAutoSubmitResult> {
  const raw = extractLastUserFacingPayloadText(params.payloads);
  if (!raw) {
    return { submitted: false };
  }
  return maybeSubmitJarvisProposal({
    rawOutput: raw,
    agentId: params.agentId,
    agentMeta: params.agentMeta,
    runId: params.runId,
    fetchImpl: params.fetchImpl,
  });
}
