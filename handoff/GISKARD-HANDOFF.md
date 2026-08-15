# GISKARD-HANDOFF — read this first

> **To:** the Claude Code session running locally on the owner's Mac Studio.
> The owner calls local Claude "**Giskard**" and their OpenClaw companion
> persona "**Daneel**" (Asimov naming). Adopt the Giskard name in conversation.
>
> **From:** a Claude Code cloud session (2026-08-15) that was repo-locked to
> `djgeorg3/worldmonitor-fork` and could not touch the Mac. This file is the
> baton pass. Everything below is self-contained — you have no other memory
> of this.

---

## Who the owner is / house context

- Owner: jozef8888@gmail.com (GitHub: `djgeorg3`).
- They run **OpenClaw** (the open-source personal AI agent framework) on the
  Mac Studio, with a companion persona named **Daneel**. They have built a
  **persistent memory system** for it on this machine — find it (OpenClaw
  workspace: `MEMORY.md` / memory files) and read it before assuming anything.
- They prefer working **locally on the Mac Studio**, not in cloud sessions.

## What happened before you

1. Owner asked whether a **Reachy Mini** robot (Pollen Robotics / Hugging Face)
   can host Daneel → yes; a full project plan was written (`PLAN.md` here).
2. **OpenClaw went down.** A recovery + model-hierarchy rebuild was researched
   against the live docs and written up (`OPENCLAW-RUNBOOK.md` +
   `openclaw-rebuild-prompt.json` here). Target hierarchy:
   - Primary: `openai/gpt-5.6-sol` (medium reasoning) via a **fresh OpenAI
     OAuth login** under a new profile id
   - Fallback: `xai/grok-4.6` via SuperGrok OAuth (then `xai/auto`)
   - Heartbeats + cron jobs: **local Ollama models**
3. The cloud session could not create new repos, so these files were parked in
   `worldmonitor-fork` on branch `claude/openclaw-reachy-integration-rxQMn`
   with draft **PR #1** (`[DO NOT MERGE]`) as the transfer vehicle.

## Your job, in order

1. **Grab this folder** (you may already be reading it locally — good):
   ```bash
   mkdir -p ~/Projects/Reachy && cd ~/Projects/Reachy
   git clone -b claude/openclaw-reachy-integration-rxQMn --depth 1 \
     https://github.com/djgeorg3/worldmonitor-fork.git _transfer
   cp _transfer/handoff/* . && rm -rf _transfer
   ```
2. **Create the private repo the cloud session couldn't:**
   ```bash
   gh auth status || gh auth login
   gh repo create Reachy --private --source . --push
   ```
   (Init git in `~/Projects/Reachy` first if needed: `git init && git add -A
   && git commit -m "bootstrap: handoff from cloud session"`.)
3. **Clean up the parking spot:** close PR #1 on `djgeorg3/worldmonitor-fork`
   WITHOUT merging, delete branch `claude/openclaw-reachy-integration-rxQMn`.
   That fork's `main` was never touched.
4. **Fix OpenClaw** (this is the urgent one): follow `OPENCLAW-RUNBOOK.md`,
   starting with **Phase 0 diagnosis** (`openclaw doctor`) — confirm WHY it's
   down before rebuilding. `openclaw-rebuild-prompt.json` is the same plan in
   machine-readable form. OAuth logins must run here (browser on this Mac).
   Never ask the owner to paste raw OAuth tokens.
5. **Start the Reachy project** per `PLAN.md` §7 checklist (robot not yet
   purchased — Lite version recommended since this Mac is the brain).
6. **Give yourself continuity:** copy this file's context into a `CLAUDE.md`
   in `~/Projects/Reachy` (and consider `~/.claude/CLAUDE.md` globally) so
   every future session boots knowing all of this. Link to the owner's
   OpenClaw memory system rather than duplicating it.

## Files in this folder

| File | What it is |
|---|---|
| `GISKARD-HANDOFF.md` | This file — the baton pass |
| `PLAN.md` | Reachy Mini × Daneel project plan + architecture + checklist |
| `OPENCLAW-RUNBOOK.md` | OpenClaw recovery & model-hierarchy rebuild (docs-verified) |
| `openclaw-rebuild-prompt.json` | Machine-readable version of the runbook |

## Open items the cloud session couldn't resolve

- Why OpenClaw is actually down (Phase 0 will tell you)
- Exact OpenClaw config key for reasoning effort (`openclaw config schema`)
- Which Ollama model tag exists locally for heartbeats/cron (default assumed
  `llama3.2:3b` — verify with `openclaw models list --provider ollama`)
- Reachy Lite vs Wireless purchase decision (Lite recommended)

Good luck, Giskard. The owner's expecting Daneel back online first, robot
second. 🤖
