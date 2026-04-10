import type { Api, Model } from "@mariozechner/pi-ai";
import { completeSimple } from "@mariozechner/pi-ai";

/** Whether we can run a one-shot `completeSimple` repair for strict JSON. */
export function canRunJarvisStrictJsonRetry(params: {
  modelProvider: string;
  apiKey?: string;
  authMode: "api-key" | "oauth" | "token" | "aws-sdk";
}): boolean {
  if (!params.apiKey?.trim()) {
    return false;
  }
  if (params.authMode === "aws-sdk") {
    return false;
  }
  if (params.modelProvider === "github-copilot") {
    return false;
  }
  return true;
}

/** User-specified one-shot repair prompt; do not paraphrase. */
export const JARVIS_STRICT_JSON_RETRY_USER_PROMPT =
  "Return only one valid JSON object. No markdown. No explanation. Required fields: kind, title, summary, source.connector.";

/**
 * Single non-agent completion to obtain strict JSON (no tools, no session).
 * Returns undefined on failure or empty text.
 */
export async function completeJarvisStrictJsonRepair(params: {
  model: Model<Api>;
  apiKey: string;
  abortSignal?: AbortSignal;
}): Promise<string | undefined> {
  const { model, apiKey, abortSignal } = params;
  try {
    const res = await completeSimple(
      model,
      {
        messages: [
          {
            role: "user",
            content: JARVIS_STRICT_JSON_RETRY_USER_PROMPT,
            timestamp: Date.now(),
          },
        ],
      },
      { apiKey, signal: abortSignal },
    );
    if (res.stopReason === "error") {
      return undefined;
    }
    const parts: string[] = [];
    for (const block of res.content) {
      if (block.type === "text") {
        parts.push(block.text);
      }
    }
    const text = parts.join("").trim();
    return text || undefined;
  } catch {
    return undefined;
  }
}
