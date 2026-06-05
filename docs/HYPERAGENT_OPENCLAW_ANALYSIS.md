# HyperAgent + OpenClaw — Analysis and Integration Guide

Research output for branch `claude/hyper-agent-analysis-kiDog`. Captures the
decision-relevant detail on whether an existing OpenClaw install can be
extended with HyperAgent (yes), what hardware is needed (modest, unless you
run local LLMs), and how to wire the two together.

This document is reference material — it does not affect the World Monitor
runtime. The companion plugin scaffold lives at `tools/openclaw-hyperagent/`.

---

## 1. What each tool is

| | HyperAgent | OpenClaw |
|---|---|---|
| Role | Browser execution engine | Orchestrator / inbox daemon |
| Package | `@hyperbrowser/agent` (npm) | `openclaw` (npm), installed globally |
| Surface | `executeTask()`, `page.ai()`, `page.extract()`, `page.perform()` | `registerTool()` plugins + channel adapters |
| Runtime | Node.js library, ephemeral per task | Long-running daemon (launchd / systemd) |
| Browser | Bundles Playwright Chromium with stealth flags | Browser is one optional tool, not bundled |
| License | MIT | Open source |

HyperAgent has two consumption surfaces, easy to confuse:
- **OSS library** (`@hyperbrowser/agent`) — you run it, you supply the LLM key.
- **Hyperbrowser hosted API** — cloud endpoint, per-task billing, exposes
  `startAndWait()` / `sessionId` / `keepBrowserOpen` style calls.

This document treats the OSS library as the default; cloud-only features are
flagged where relevant.

## 2. Architecture compare

| Dimension | HyperAgent | OpenClaw |
|---|---|---|
| Process model | Spawns Chromium per agent | Gateway + Agent + optional Nodes (WebSocket) |
| Concurrency unit | Pages within an agent (`agent.newPage()`) | Sessions (one main + sandboxed others) |
| State | Stateless unless `sessionId` reused (cloud) | Per-session memory, workspace, skills |
| Trigger | Programmatic call | Inbound message on a channel |
| Output shape | `ActionOutput` / Zod-validated struct | `{ content: [{ type: "text", text }] }` MCP-style |
| Schema lib | `zod` | `@sinclair/typebox` |
| Node version | Not strictly pinned | **Requires Node ≥ 22** |

## 3. LLM model story

HyperAgent native provider adapters: **OpenAI, Anthropic Claude, Google
Gemini, DeepSeek**. No built-in Ollama adapter. Configured per-instance:

```ts
new HyperAgent({ llm: { provider: "anthropic", model: "claude-sonnet-4-6" } });
```

OpenClaw configures its LLM at the runtime level in
`~/.openclaw/openclaw.json`:

```json
{ "agent": { "model": "anthropic/claude-sonnet-4-6" } }
```

**Important**: OpenClaw is not an LLM and does not relay LLM calls to other
processes. When HyperAgent runs under OpenClaw, both reason independently
against their configured model — you pay two streams of tokens, even if both
point at the same API key.

### ChatGPT Pro and OAuth

ChatGPT Pro ($200/month) and the OpenAI Platform API are **separate billing
products**. ChatGPT Pro grants no API quota and no OAuth-based access to
`api.openai.com`. HyperAgent's `provider: "openai"` adapter expects a real
`sk-...` Platform API key.

Reverse-engineered ChatGPT-session shims exist (e.g.
`EvanZhouDev/openai-oauth`) but violate OpenAI's ToS, break frequently, and
are not viable for a long-running OpenClaw daemon.

Cheapest viable paths today:
- **DeepSeek** API key — cents per task
- **Anthropic Claude Sonnet 4.6** — best browser-agent reasoning quality
- Either works for both OpenClaw and HyperAgent simultaneously.

## 4. Security model

| | HyperAgent | OpenClaw |
|---|---|---|
| Default trust | Whatever the calling code allows | Main session = full host; non-main = sandboxed |
| Allowlists | n/a (library) | `tools: { allow: [...] }` per session |
| Audit tooling | n/a | `openclaw doctor` |
| Stealth / anti-bot | Yes, default Playwright stealth flags | n/a |

When exposing HyperAgent through OpenClaw, mark the tools `optional: true`
so the OpenClaw allowlist gates them. Otherwise a powerful browser tool is
available in every session by default, which defeats OpenClaw's security
model.

## 5. Hardware floor

| Scenario | Floor | Notes |
|---|---|---|
| OpenClaw only, cloud LLM | Pi 5 4–8 GB or VPS 2 vCPU / 2 GB | Orchestration is cheap |
| OpenClaw + HyperAgent local, cloud LLM | Mac Mini M4 16 GB or VPS 4 vCPU / 8 GB | Chromium uses ~300 MB–1 GB per session |
| Same + many parallel sessions | Beefier box, or `browserProvider: "Hyperbrowser"` | Cloud offload removes local browser ceiling |
| Local LLM via Ollama | 8B → 8 GB + GPU / Apple Silicon; 70B → 64 GB+ | HyperAgent has no native Ollama adapter |

A Mac you already own running OpenClaw + HyperAgent against a cloud LLM is
the realistic sweet spot. No new hardware required.

## 6. Integration patterns

### Pattern A — In-process OpenClaw plugin (recommended)

OpenClaw's plugin system loads a TypeScript module that registers tools.
The tool's `execute()` callback spins up a HyperAgent, runs a task, returns
the output. Scaffold included at `tools/openclaw-hyperagent/`.

Trade-offs: simplest setup, shared process, shared resource limits. A
HyperAgent crash takes the OpenClaw plugin worker with it.

### Pattern B — MCP bridge

Run HyperAgent in its own process behind an MCP server. OpenClaw consumes
it as a remote tool source. HyperAgent itself supports MCP **clients** via
`initializeMCPClient()` — exposing it as an MCP server requires a thin
wrapper.

Trade-offs: stronger crash isolation, independent resource limits, reusable
by other MCP clients (Claude Desktop, etc.). More moving parts.

Default to Pattern A; switch to Pattern B if Chromium instability becomes a
problem or you want HyperAgent reusable beyond OpenClaw.

## 7. Pitfalls

1. **`closeAgent()` in `finally` always.** Chromium child processes outlive
   failed `execute()` calls — a long-running daemon will leak browsers.
2. **Two LLM bills.** OpenClaw reasons over tools; HyperAgent reasons over
   pages. Same key works for both, but watch the meter.
3. **Schema mismatch (Zod vs TypeBox).** Translate at the seam; don't try
   to share schema objects.
4. **Node version.** OpenClaw needs Node ≥ 22 — align HyperAgent's runtime
   to match.
5. **Concurrency.** Each invocation spawns Chromium. Multiple OpenClaw
   sessions in parallel → multiple browsers. Serialize, cap concurrency in
   the plugin, or flip to `browserProvider: "Hyperbrowser"`.
6. **Optional flag matters.** Without `optional: true`, powerful tools
   bypass OpenClaw's allowlist.
7. **OSS vs cloud API.** `startAndWait()` / `keepBrowserOpen` / `sessionId`
   are cloud-API concepts; `executeTask()` / `customActions` /
   `initializeMCPClient` are OSS lib concepts. Do not mix.
8. **Stealth flags default-on.** Override if you specifically need a clean
   user agent.
9. **Chromium cache ownership.** Playwright installs Chromium to
   `~/Library/Caches/ms-playwright/`. If the OpenClaw daemon runs as a
   different user than your shell, the install in your shell won't be
   visible to the daemon. Run `npx playwright install chromium` **as the
   daemon user**.

## 8. Decision matrix

| Goal | Layer to pick |
|---|---|
| One-off browser scrapes from a script | HyperAgent only |
| Always-on agent in WhatsApp / Telegram | OpenClaw only |
| Always-on agent that can also browse | OpenClaw + HyperAgent plugin (Pattern A) |
| Same, with crash isolation | OpenClaw + HyperAgent via MCP (Pattern B) |
| Massive parallel browser fleets | HyperAgent w/ Hyperbrowser cloud provider |

## 9. Original questions, settled

1. **Can an existing OpenClaw agent be wired into HyperAgent?** Yes. Keep
   OpenClaw as-is (channels, memory, allowlists, existing plugins) and add a
   plugin that exposes `browse_web` / `extract_from_url` tools whose
   `execute()` calls `HyperAgent.executeTask()` / `page.extract()`. No
   rewrite.
2. **Does it need expensive hardware?** No, provided you use a cloud LLM.
   A Mac Mini M4 16 GB or a modest VPS is sufficient. Only local LLM
   inference forces a serious hardware budget.

## 10. References

- HyperAgent — https://github.com/hyperbrowserai/HyperAgent
- HyperAgent AGENTS.md — https://github.com/hyperbrowserai/HyperAgent/blob/main/AGENTS.md
- Hyperbrowser hosted docs — https://www.hyperbrowser.ai/docs/agents/hyperagent
- OpenClaw — https://github.com/openclaw/openclaw
- OpenClaw plugin / agent-tools docs — https://docs.openclaw.ai/plugins/agent-tools
- OpenClaw Raspberry Pi install — https://docs.openclaw.ai/install/raspberry-pi
- OpenAI plans — https://chatgpt.com/pricing/
- OpenAI API pricing — https://openai.com/api/pricing/
