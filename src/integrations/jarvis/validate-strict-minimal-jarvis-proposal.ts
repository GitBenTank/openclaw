import { mergeProposalRoot } from "./normalize-proposal.js";

/**
 * Enforces the minimal Jarvis ingress object the auto-submit path expects before
 * normalization or HTTP — no defaults, no guessing, no partial repair.
 */
export function validateStrictMinimalJarvisProposal(
  parsed: Record<string, unknown>,
): { ok: true; root: Record<string, unknown> } | { ok: false; reason: string } {
  const root = mergeProposalRoot(parsed);

  if (typeof root.kind !== "string" || !root.kind.trim()) {
    return { ok: false, reason: "missing_or_empty_kind" };
  }
  if (typeof root.title !== "string" || !root.title.trim()) {
    return { ok: false, reason: "missing_or_empty_title" };
  }
  if (typeof root.summary !== "string" || !root.summary.trim()) {
    return { ok: false, reason: "missing_or_empty_summary" };
  }
  if (!root.source || typeof root.source !== "object" || Array.isArray(root.source)) {
    return { ok: false, reason: "missing_or_invalid_source" };
  }
  const connector = (root.source as Record<string, unknown>).connector;
  if (typeof connector !== "string" || !connector.trim()) {
    return { ok: false, reason: "missing_or_invalid_connector" };
  }

  return { ok: true, root };
}
