import { Type } from "@sinclair/typebox";
import type { OpenClawPluginApi } from "../../../src/plugins/types.js";
import { postJarvisIngress, preflightJarvis } from "./ingress.js";

export function createJarvisIngressTool(_api: OpenClawPluginApi) {
  return {
    name: "jarvis_propose_system_note",
    label: "Jarvis Propose System Note",
    description:
      "Propose a system note to Jarvis HUD. Requires approval before execution. OpenClaw can only propose; Jarvis is the approval gate.",
    parameters: Type.Object({
      title: Type.String({ description: "Note title." }),
      summary: Type.String({ description: "Brief summary for the approval queue." }),
      markdown: Type.Optional(Type.String({ description: "Optional markdown body." })),
    }),

    async execute(_id: string, params: Record<string, unknown>) {
      const title = typeof params.title === "string" ? params.title : "";
      const summary = typeof params.summary === "string" ? params.summary : "";
      if (!title.trim() || !summary.trim()) {
        throw new Error("title and summary required");
      }

      const runPreflight = process.env.JARVIS_PREFLIGHT !== "false";
      if (runPreflight) {
        await preflightJarvis();
      }

      const result = await postJarvisIngress({
        kind: "system.note",
        title: title.trim(),
        summary: summary.trim(),
        payload: { note: typeof params.markdown === "string" ? params.markdown : "" },
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        details: result,
      };
    },
  };
}
