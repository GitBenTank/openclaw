import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractLastUserFacingPayloadText,
  maybeSubmitJarvisProposal,
} from "./maybe-auto-submit.js";
import {
  normalizeProposalForJarvisIngress,
  tryParseJsonObjectFromAssistantText,
} from "./normalize-proposal.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("tryParseJsonObjectFromAssistantText", () => {
  it("returns null for prose", () => {
    expect(tryParseJsonObjectFromAssistantText("hello")).toBeNull();
  });

  it("parses fenced json", () => {
    const o = tryParseJsonObjectFromAssistantText(
      '```json\n{"kind":"system.note","title":"t","summary":"s"}\n```',
    );
    expect(o?.kind).toBe("system.note");
  });
});

describe("normalizeProposalForJarvisIngress", () => {
  it("returns null without kind", () => {
    expect(normalizeProposalForJarvisIngress({ title: "x" }, {})).toBeNull();
  });

  it("uses forge for code.diff", () => {
    const b = normalizeProposalForJarvisIngress(
      { kind: "code.diff", title: "T", summary: "S", payload: { title: "T", code: "x" } },
      { agent: "alfred", provider: "openai", model: "openai/gpt-4o" },
    );
    expect(b?.builder).toBe("forge");
    expect(b?.source).toEqual({ connector: "openclaw" });
  });

  it("flattens proposal wrapper", () => {
    const b = normalizeProposalForJarvisIngress(
      {
        proposal: { kind: "system.note", title: "Inner", summary: "S" },
        traceId: "tr-1",
      },
      { agent: "alfred", provider: "openai", model: "openai/gpt-4o" },
    );
    expect(b?.kind).toBe("system.note");
    expect(b?.traceId).toBe("tr-1");
  });
});

describe("maybeSubmitJarvisProposal", () => {
  it("no-ops when flag off", async () => {
    vi.stubEnv("OPENCLAW_JARVIS_AUTO_SUBMIT", "0");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const r = await maybeSubmitJarvisProposal({
      rawOutput: '{"kind":"system.note","title":"a","summary":"b"}',
      agentMeta: { provider: "openai", model: "gpt-4o" },
      runId: "r1",
    });
    expect(r.submitted).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("submits when enabled and ingress returns ok", async () => {
    vi.stubEnv("OPENCLAW_JARVIS_AUTO_SUBMIT", "1");
    vi.stubEnv("JARVIS_INGRESS_OPENCLAW_SECRET", "x".repeat(32));
    vi.stubEnv("JARVIS_BASE_URL", "http://127.0.0.1:9");
    const fetchSpy = vi.fn(async () =>
      Promise.resolve(
        new Response(JSON.stringify({ ok: true, id: "p1", traceId: "t1", status: "queued" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const r = await maybeSubmitJarvisProposal({
      rawOutput: '{"kind":"system.note","title":"a","summary":"b"}',
      agentMeta: { provider: "openai", model: "gpt-4o" },
      runId: "r1",
    });
    expect(r.submitted).toBe(true);
    expect(r.id).toBe("p1");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not throw when fetch fails", async () => {
    vi.stubEnv("OPENCLAW_JARVIS_AUTO_SUBMIT", "1");
    vi.stubEnv("JARVIS_INGRESS_OPENCLAW_SECRET", "y".repeat(32));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("network down"))),
    );

    const r = await maybeSubmitJarvisProposal({
      rawOutput: '{"kind":"system.note","title":"a","summary":"b"}',
      agentMeta: {},
      runId: "r1",
    });
    expect(r.submitted).toBe(false);
    expect(r.error).toContain("network down");
  });

  it("does not submit when assistant text is not JSON", async () => {
    vi.stubEnv("OPENCLAW_JARVIS_AUTO_SUBMIT", "1");
    vi.stubEnv("JARVIS_INGRESS_OPENCLAW_SECRET", "z".repeat(32));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const r = await maybeSubmitJarvisProposal({
      rawOutput: "Here is my helpful explanation with no JSON.",
      agentMeta: {},
      runId: "r1",
    });
    expect(r.submitted).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not submit when JSON object lacks a proposal kind", async () => {
    vi.stubEnv("OPENCLAW_JARVIS_AUTO_SUBMIT", "1");
    vi.stubEnv("JARVIS_INGRESS_OPENCLAW_SECRET", "z".repeat(32));
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const r = await maybeSubmitJarvisProposal({
      rawOutput: '{"foo":1}',
      agentMeta: {},
      runId: "r1",
    });
    expect(r.submitted).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("extractLastUserFacingPayloadText", () => {
  it("skips reasoning and errors", () => {
    expect(
      extractLastUserFacingPayloadText([{ text: "{}", isReasoning: true }, { text: "hi" }]),
    ).toBe("hi");
  });
});
