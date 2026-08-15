# Reachy × Daneel — Project Plan & Handoff

> **Purpose of this file:** This is a self-contained handoff so a fresh Claude Code
> session (e.g. running locally on the Mac Studio) can pick up exactly where the
> previous session left off. There is **no shared memory between Claude sessions** —
> everything that matters must live in this repo. Read this top to bottom first.

---

## 1. Goal

Get a **Reachy Mini** desktop robot and wire in the owner's AI companion,
**"OpenClaw AI Companion — Daneel"**, as the robot's brain. The robot is the
*body* (face, voice, ears, eyes, expressive motion); Daneel is the *mind*.

End state: you talk to the robot, Daneel (the AI) thinks/responds, and the robot
speaks back and moves expressively (head, body, antennas) to match.

---

## 2. What "OpenClaw / Daneel" is (RESOLVED)

**OpenClaw** is the open-source personal AI agent framework (formerly
Clawdbot/Moltbot). The owner runs it on the Mac Studio with a companion persona
named **Daneel** (a.k.a. Giskard). It has:
- A model hierarchy (primary cloud model + fallbacks + local Ollama models)
- Persistent memory files (MEMORY.md + memory system) on the Mac Studio
- Cron jobs and heartbeats
- A gateway daemon exposing chat channels

Integration shape: OpenClaw is effectively **case (D)** — an assistant stack
with its own brain and memory. The robot integration should talk to OpenClaw's
gateway/API locally, treating Reachy as a new input/output surface (mic in →
OpenClaw chat → TTS + motion out).

Capture here when known:
- OpenClaw gateway endpoint + auth for local API calls
- Whether STT/TTS run inside OpenClaw or in the robot bridge

---

## 3. The hardware — Reachy Mini

Open-source desktop robot by **Pollen Robotics** (a Hugging Face company).
Expressive, **not** mobile — it gestures, it doesn't walk or grab.

- ~11 in / 28 cm tall, ~1.5 kg
- **6 DoF head**, rotating body, 2 antennas — **9 servos** total
- **Camera**, **microphones**, **speaker**
- Python SDK, **Apache 2.0**, deep Hugging Face integration (models + app store)

### Two versions — DECISION NEEDED
| | **Lite (~$299)** | **Wireless (~$449)** |
|---|---|---|
| Brain | None — tethers via **USB** to a Mac/Linux host | Built-in **Raspberry Pi 5** |
| Power | USB | Battery + wireless charging |
| Mics | 2 | 4 |
| Extras | — | WiFi, IMU |

Recommendation: since OpenClaw/Daneel runs on the **Mac Studio**, the **Lite**
tethered to the Mac is the natural fit (the Mac is already the brain). Wireless
only if the robot must roam away from the desk (it would call the Mac over WiFi).

**Links:** [Docs](https://huggingface.co/docs/reachy_mini/index) ·
[SDK (GitHub)](https://github.com/pollen-robotics/reachy_mini) ·
[Announcement](https://huggingface.co/blog/reachy-mini) ·
[Specs](https://www.reachy-mini.org/specifications.html) ·
[PyPI: reachy-mini](https://pypi.org/project/reachy-mini/)

---

## 4. Architecture

```
   ┌─────────── Reachy Mini (body) ───────────┐
   │  mic(s) ──▶ [audio]                       │
   │  camera ──▶ [frames]                      │
   │                                           │
   │  speaker ◀── [audio out]                  │
   │  9 servos ◀── [head/body/antenna motion]  │
   └───────────────────┬───────────────────────┘
                       │  reachy_mini Python SDK (USB to Mac Studio)
                       ▼
   ┌─────────── Bridge (our code, on the Mac) ─┐
   │  1. capture audio  → STT (speech-to-text)  │
   │  2. text  ────────▶ OpenClaw gateway API   │
   │  3. reply text ───▶ TTS (text-to-speech)   │
   │  4. reply/mood ───▶ MotionMapper → servos  │
   └───────────────────┬───────────────────────┘
                       ▼
            ┌──── OpenClaw / Daneel ─────┐
            │  model hierarchy + memory  │
            │  (already running on Mac)  │
            └────────────────────────────┘
```

Core loop: **perceive → think (Daneel via OpenClaw) → speak + express.**

---

## 5. Proposed repo layout (`Reachy`)

```
Reachy/
├── README.md
├── PLAN.md                  # this file
├── pyproject.toml           # deps: reachy-mini, sounddevice, etc.
├── .env.example             # gateway endpoint etc. (never commit real .env)
├── src/
│   └── reachy_daneel/
│       ├── __init__.py
│       ├── main.py          # entrypoint: runs the perceive→think→act loop
│       ├── robot.py         # thin wrapper over reachy_mini SDK
│       ├── daneel_client.py # adapter to OpenClaw gateway API
│       ├── audio.py         # mic capture + STT, TTS + speaker playback
│       └── motion.py        # MotionMapper: mood/intent → servo gestures
└── tests/
```

---

## 6. The seam: `DaneelClient` interface

```python
# src/reachy_daneel/daneel_client.py
from dataclasses import dataclass

@dataclass
class DaneelReply:
    text: str
    mood: str = "neutral"   # drives MotionMapper: neutral|happy|thinking|alert...

class DaneelClient:
    """Adapter to OpenClaw's local gateway (Daneel persona)."""
    def respond(self, user_text: str) -> DaneelReply:
        raise NotImplementedError  # wire to OpenClaw's local API/webhook
```

Start with a `MockDaneelClient` that echoes canned replies so the robot loop +
motion can be tested **before** wiring the gateway.

---

## 7. First-session checklist (do these in order)

1. [ ] Create the **private** GitHub repo `Reachy` (owner does this; cloud
       sessions are repo-locked and couldn't).
2. [ ] Drop this `PLAN.md` into it and commit.
3. [ ] Confirm OpenClaw's local API surface for the bridge (Section 2 notes).
4. [ ] **Pick the Reachy version** (Section 3 — Lite recommended).
5. [ ] `pip install reachy-mini`; confirm SDK imports and (if hardware present)
       connects.
6. [ ] Scaffold the layout in Section 5 with a `MockDaneelClient`.
7. [ ] Get the **bare loop** working: speak a hard-coded line + do one head
       nod via the SDK. Prove body control end-to-end.
8. [ ] Add **STT + TTS** (or route audio through OpenClaw if it handles voice).
9. [ ] Replace the mock with the **real OpenClaw gateway adapter**.
10. [ ] Map **moods → gestures** in `MotionMapper` for expressiveness.

---

## 8. Open questions (keep updated)

- Exact OpenClaw gateway endpoint/auth for local API calls from the bridge
- Lite or Wireless Reachy? (Lite recommended — Mac Studio is the brain)
- Wake-word / push-to-talk, or always-listening?
- Does OpenClaw handle voice (STT/TTS) already, or does the bridge add it?

---

## 9. Context notes / history

- This plan originated in an unrelated repo (`worldmonitor-fork`, a news/intel
  dashboard) where an empty branch `claude/openclaw-reachy-integration-*` was
  created by mistake. **No Reachy code was ever written there** — clean slate.
- OpenClaw model hierarchy was rebuilt separately — see OPENCLAW-RUNBOOK.md
  (gpt-5.6-sol primary, grok-4.6 fallback, local Ollama for heartbeats/cron).
- "Daneel" = R. Daneel Olivaw, Asimov's humanoid robot; "Giskard" is the
  owner's nickname for Claude sessions.
