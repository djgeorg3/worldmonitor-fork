# openclaw-hyperagent

OpenClaw plugin that exposes HyperAgent (Playwright + LLM browser automation)
as two registered tools: `browse_web` and `extract_from_url`.

See `docs/HYPERAGENT_OPENCLAW_ANALYSIS.md` for the full design and trade-offs.

## Requirements

- macOS / Linux with **Node.js ≥ 22**
- An existing OpenClaw install (gateway ≥ `2026.3.24-beta.2`)
- An LLM API key for one of: `anthropic`, `openai`, `gemini`, `deepseek`

## Install

Copy or symlink this directory into your OpenClaw extensions path, then:

```bash
cd <openclaw-extensions>/openclaw-hyperagent
npm install
# postinstall downloads Chromium (~400 MB) to ~/Library/Caches/ms-playwright
```

Run `npx playwright install chromium` **as the same user the OpenClaw daemon
runs as** — otherwise the daemon cannot see the Chromium binary.

## Configure

In `~/.openclaw/openclaw.json`, opt into the tools (they ship as
`optional: true`):

```json
{
  "tools": { "allow": ["browse_web", "extract_from_url"] },
  "plugins": {
    "hyperagent": { "provider": "anthropic", "model": "claude-sonnet-4-6" }
  }
}
```

Set the LLM key in the OpenClaw daemon environment, e.g. via
`~/.openclaw/env`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Reload:

```bash
launchctl kickstart -k gui/$(id -u)/com.openclaw.gateway
openclaw plugins list | grep hyperagent
```

## Smoke test

From any allowed channel:

> Use `browse_web` to open hacker news and tell me the top 3 titles.

A `Chromium Helper` process should appear in Activity Monitor while the task
runs.

## Caveats

- `browse_web` spawns Chromium per call. Cap concurrency at the channel level
  or flip HyperAgent to `browserProvider: "Hyperbrowser"` for cloud scaling.
- Two LLM streams: OpenClaw reasons over tools, HyperAgent reasons over the
  page. Both bill against your provider key.
- `closeAgent()` runs in `finally` to keep Chromium from leaking across
  failed tasks.
- Cloud-API HyperAgent flags (`startAndWait`, `sessionId`, `keepBrowserOpen`)
  are not used here — this plugin targets the OSS library.
