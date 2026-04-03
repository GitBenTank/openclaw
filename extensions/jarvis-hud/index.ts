import type { AnyAgentTool, OpenClawPluginApi } from "../../src/plugins/types.js";
import { createJarvisIngressTool } from "./src/jarvis-tool.js";

export default function register(api: OpenClawPluginApi) {
  api.registerTool(createJarvisIngressTool(api) as unknown as AnyAgentTool, { optional: true });
}
