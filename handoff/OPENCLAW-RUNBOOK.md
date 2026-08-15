# OpenClaw Recovery & Model-Hierarchy Rebuild — Runbook

> **Run this on the machine that hosts OpenClaw (Mac Studio), not in a cloud
> session.** OAuth flows open a browser; local models live there; the gateway
> daemon lives there. Hand this file to Claude Code running locally, or follow
> it yourself.
>
> Sources (verified 2026-08-15):
> [Models](https://docs.openclaw.ai/concepts/models) ·
> [Model providers](https://docs.openclaw.ai/concepts/model-providers) ·
> [OAuth](https://docs.openclaw.ai/concepts/oauth) ·
> [OpenAI provider](https://docs.openclaw.ai/providers/openai) ·
> [xAI provider](https://docs.openclaw.ai/providers/xai) ·
> [Heartbeat](https://docs.openclaw.ai/gateway/heartbeat)

---

## 0. Diagnose FIRST — "OpenClaw is down" may not be a model problem

Rebuilding the model hierarchy won't fix a dead daemon. Establish the actual
failure before changing config:

```bash
openclaw --version           # is the CLI alive?
openclaw doctor              # built-in diagnostics
openclaw gateway status      # is the gateway daemon running?
openclaw models status       # which auth profiles are healthy/expired?
openclaw logs --tail 100     # what actually broke?
```

**If the outage is an expired OpenAI OAuth token** (likely, given the plan to
re-login), `models status` will show the profile unhealthy — proceed to Step 2.
If it's something else (daemon crash, port conflict, disk), fix that first and
*then* do the model work.

## 1. Update everything

```bash
openclaw update                       # or: npm i -g openclaw@latest
openclaw doctor                       # re-verify after update
ollama --version || brew install ollama   # local model runtime
ollama pull llama3.2:3b               # pick your local workhorse (see §4)
ollama pull qwen3:8b                  # optional second local model
```

## 2. Primary: OpenAI GPT-5.6 SOL via a NEW OAuth login

Do **not** paste raw tokens anywhere. Re-run the OAuth flow with a fresh
profile ID so the old (dead) credential can be deprioritized cleanly:

```bash
# new login under a distinct profile id
openclaw models auth login --provider openai --profile-id openai:business-2026-08

# headless box? use device-code flow instead:
# openclaw models auth login --provider openai --device-code --profile-id openai:business-2026-08

openclaw models status        # confirm the new profile is healthy
```

Then make the new profile win via auth ordering (`auth.order.openai`) and
remove/demote the stale one.

Notes:
- Model ref is `openai/gpt-5.6-sol` (flagship tier; `terra` = balanced,
  `luna` = fast/cheap).
- "Medium thinking" is a **runtime reasoning control**, not part of the model
  string — set it in agent defaults (see config below) and verify the exact
  key on your install with `openclaw config schema | grep -i reasoning`.

## 3. Fallback: Grok 4.6 via SuperGrok OAuth

```bash
openclaw models auth login --provider xai --method oauth
openclaw models list --provider xai    # confirm grok-4.6 is selectable
```

- Pin `xai/grok-4.6`, or use `xai/auto` to track xAI's authenticated default
  automatically. Pinning is safer for a deterministic fallback; `auto` is
  lower-maintenance. This runbook pins 4.6 and adds `xai/auto` behind it.

## 4. Config — the model hierarchy

Merge into `~/.openclaw/openclaw.json` (JSON5). Adjust the Ollama model tag to
what the Mac Studio actually has pulled (`openclaw models list --provider ollama`):

```json5
{
  agents: {
    defaults: {
      model: {
        primary: "openai/gpt-5.6-sol",
        // runtime reasoning control — verify exact key via `openclaw config schema`
        reasoningEffort: "medium",
        fallbacks: [
          "xai/grok-4.6",   // SuperGrok OAuth
          "xai/auto",       // tracks xAI default if 4.6 ref ever goes stale
          "ollama/llama3.2:3b"  // last-resort local, keeps Daneel alive offline
        ]
      },
      // cheap background utility work → local
      utilityModel: "ollama/llama3.2:3b",

      // HEARTBEATS → local model
      heartbeat: {
        every: "30m",
        model: "ollama/llama3.2:3b",
        target: "owner",
        lightContext: true,      // skip bootstrap files
        isolatedSession: true,   // ~100K tokens → ~2-5K per beat
        timeoutSeconds: 45
      }
    }
  }
}
```

**Cron jobs → local model** (per-job, at creation or by editing the job):

```bash
openclaw cron add --name nightly-digest \
  --schedule "0 7 * * *" \
  --model "ollama/llama3.2:3b" \
  --message "..."
# strict local-only (no cloud fallback): set fallbacks: [] in the job payload
```

Existing jobs: `openclaw cron list`, then update each with
`--model "ollama/llama3.2:3b"`. Use `fallbacks: []` per job if a cron must
NEVER burn cloud quota; omit it if you'd rather the job fall back to the
cloud chain when Ollama is down.

## 5. Restart & verify (success criteria)

```bash
openclaw gateway restart
openclaw models status                 # openai + xai profiles healthy, ollama reachable
openclaw agent --message "ping"        # answered by gpt-5.6-sol (check logs for model used)
# simulate primary failure: temporarily demote the openai profile, ping again → grok-4.6
openclaw logs --tail 50                # confirm heartbeat runs on ollama/… model
openclaw cron run nightly-digest --dry-run   # confirms job model resolution
```

Done = all five checks pass.

## 6. Safety notes

- **Never paste OAuth tokens into prompts/chats** — always use the CLI login
  flows; tokens live in OpenClaw's auth store.
- Local-model quality: a 3B model is fine for heartbeats/digest crons; if a
  cron needs real reasoning, point that one job at the cloud chain instead.
- Keep the old OpenAI profile until the new one is verified, then remove it.
