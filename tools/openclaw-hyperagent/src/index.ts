import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { HyperAgent } from "@hyperbrowser/agent";
import { z } from "zod";

type Provider = "anthropic" | "openai" | "gemini" | "deepseek";

interface PluginConfig {
  provider?: Provider;
  model?: string;
}

const DEFAULTS: Required<PluginConfig> = {
  provider: "anthropic",
  model: "claude-sonnet-4-6",
};

async function withAgent<T>(
  cfg: Required<PluginConfig>,
  fn: (agent: HyperAgent) => Promise<T>,
): Promise<T> {
  const agent = new HyperAgent({
    llm: { provider: cfg.provider, model: cfg.model },
  });
  try {
    return await fn(agent);
  } finally {
    await agent.closeAgent();
  }
}

export default definePluginEntry({
  id: "hyperagent",
  register(api, ctx?: { config?: PluginConfig }) {
    const cfg = { ...DEFAULTS, ...(ctx?.config ?? {}) };

    api.registerTool(
      {
        name: "browse_web",
        description:
          "Execute a natural-language browser task with HyperAgent and return the result text.",
        parameters: Type.Object({
          task: Type.String({
            description: "Plain-English browser task, e.g. 'open hn and list top 5 titles'",
          }),
        }),
        async execute(_id, { task }) {
          const out = await withAgent(cfg, (a) => a.executeTask(task));
          return {
            content: [{ type: "text", text: String(out.output ?? "") }],
          };
        },
      },
      { optional: true },
    );

    api.registerTool(
      {
        name: "extract_from_url",
        description:
          "Open a URL and extract structured data for the requested fields.",
        parameters: Type.Object({
          url: Type.String({ description: "Absolute URL to open" }),
          fields: Type.Array(Type.String(), {
            description: "Field names to extract, e.g. ['title','price','rating']",
          }),
        }),
        async execute(_id, { url, fields }) {
          const schema = z.object(
            Object.fromEntries(fields.map((f) => [f, z.string()])),
          );
          const data = await withAgent(cfg, async (a) => {
            const page = await a.newPage();
            await page.goto(url);
            return page.extract(`Extract: ${fields.join(", ")}`, schema);
          });
          return {
            content: [{ type: "text", text: JSON.stringify(data) }],
          };
        },
      },
      { optional: true },
    );
  },
});
