/**
 * Parse assistant output that may be raw JSON or fenced ```json ... ``` blocks.
 * Returns a plain object only (not arrays / primitives).
 */
export function tryParseJsonObjectFromAssistantText(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let candidate = trimmed;
  const fence = /^```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/im.exec(trimmed);
  if (fence?.[1]) {
    candidate = fence[1].trim();
  }

  try {
    const parsed: unknown = JSON.parse(candidate);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function mergeProposalRoot(obj: Record<string, unknown>): Record<string, unknown> {
  const inner = obj.proposal;
  if (inner && typeof inner === "object" && !Array.isArray(inner)) {
    const { proposal: _drop, ...rest } = obj;
    return { ...(inner as Record<string, unknown>), ...rest };
  }
  return { ...obj };
}

function isForgeOrientedKind(kind: string): boolean {
  const k = kind.toLowerCase();
  if (k === "code.diff" || k.includes("code")) {
    return true;
  }
  return /plan|impl|build|write|patch|diff/i.test(kind);
}

export type NormalizeJarvisProposalDefaults = {
  agent?: string;
  builderForge?: string;
  builderDefault?: string;
  provider?: string;
  model?: string;
};

/**
 * Build a flat Jarvis ingress body from a parsed JSON object.
 * Returns null if `kind` is missing or not a non-empty string.
 */
export function normalizeProposalForJarvisIngress(
  parsed: Record<string, unknown>,
  defaults: NormalizeJarvisProposalDefaults,
): Record<string, unknown> | null {
  const root = mergeProposalRoot(parsed);
  const kindRaw = root.kind;
  if (typeof kindRaw !== "string" || !kindRaw.trim()) {
    return null;
  }
  const kind = kindRaw.trim();

  const payload =
    root.payload && typeof root.payload === "object" && !Array.isArray(root.payload)
      ? (root.payload as Record<string, unknown>)
      : {};

  const titleFromPayload = typeof payload.title === "string" ? payload.title.trim() : "";
  const title =
    (typeof root.title === "string" && root.title.trim()) ||
    titleFromPayload ||
    "OpenClaw proposal";

  const summaryFromPayload = typeof payload.summary === "string" ? payload.summary.trim() : "";
  const summary =
    (typeof root.summary === "string" && root.summary.trim()) || summaryFromPayload || title;

  const source =
    root.source && typeof root.source === "object" && !Array.isArray(root.source)
      ? { ...(root.source as Record<string, unknown>) }
      : {};
  if (typeof source.connector !== "string" || !source.connector.trim()) {
    source.connector = "openclaw";
  }

  const builderDefault = defaults.builderDefault ?? "openclaw";
  const builderForge = defaults.builderForge ?? "forge";
  const builder =
    typeof root.builder === "string" && root.builder.trim()
      ? root.builder.trim()
      : isForgeOrientedKind(kind)
        ? builderForge
        : builderDefault;

  const agent =
    typeof root.agent === "string" && root.agent.trim()
      ? root.agent.trim()
      : (defaults.agent ?? "alfred");

  const provider =
    typeof root.provider === "string" && root.provider.trim()
      ? root.provider.trim()
      : (defaults.provider ?? "openai");

  const model =
    typeof root.model === "string" && root.model.trim()
      ? root.model.trim()
      : (defaults.model ?? "openai/gpt-4o");

  const body: Record<string, unknown> = {
    kind,
    title,
    summary,
    source,
    payload,
    agent,
    builder,
    provider,
    model,
  };

  for (const extra of ["traceId", "id", "status"] as const) {
    const v = root[extra];
    if (v !== undefined && v !== null) {
      body[extra] = v;
    }
  }

  return body;
}
