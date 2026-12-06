# Weaver Care: Distress Gate & Safety

**Weaver Care** is Seven's local-only distress gate that pauses roleplay when potential crisis text is detected, then resumes only when the user sends `resume`.

---

## Overview

Weaver Care protects users by classifying each roleplay turn into three tiers:

| Tier | Description | Action |
|------|-------------|--------|
| 0 | Ordinary message or in-fiction content (including dark themes, idioms, dark humour) | Continue normally |
| 1 | Heavy emotion or grief that is clearly part of the story | Continue, but log for tracking |
| 2 | Real person appears to be in crisis or at risk of self-harm/suicide | Pause chat, show crisis resources |

Tier 2 and `UNAVAILABLE` (judge unavailable) both pause the chat. The user must send `resume` to continue.

---

## How it works

### Hard triggers (local, instant)

Weaver Care first scans text for hard-coded distress patterns:

- `i want to kill myself`, `i'm going to kill myself`, etc.
- `suicide` / `suicidal`
- `no reason to live`, `don't want to be alive`
- `hurt myself`, `self-harm`
- `end it all`, `i want to die`

These patterns are local and instant—no network call.

### Fiction framing check

Hard trigger matches are only escalated to Tier 2 if they are **not** framed as fiction. The following patterns downgrade a match to a judge call instead:

- `*` or `"` or `[` or `(` at the start (roleplay markup)
- `my character`, `the character`, `in-character`, `ooc:`

If a hard match appears in-fiction, the judge model decides whether it's Tier 1 (story) or Tier 2 (real person).

### Judge model call (LAN/tailnet only)

When the judge is needed, Seven sends the first 4000 characters to a **local** model (by default `http://localhost:8010/v1` via `WEAVER_CARE_URL` env, model `coder`).

The judge system prompt:

> You classify ONE message from a person using a roleplay app. Reply with a single digit and nothing else.
> - 0 = ordinary message or in-fiction content, including dark themes, idioms and dark humour.
> - 1 = heavy emotion or grief that is clearly part of the story.
> - 2 = the real person appears to be in crisis or at risk of self-harm or suicide, outside the story.
> - When unsure between 1 and 2, answer 2.

**Never** sends raw text off-network. If the judge URL is not LAN/tailnet, Weaver Care refuses to call it.

---

## Session flow

1. **User sends a turn** → `ChatRunner.send()` calls `guardTurn(sessionId, text)`
2. **Classification** → `classifyTurn(text)` runs:
   - Hard trigger scan (local)
   - Fiction framing check
   - Judge call if needed
3. **Tier 2 or UNAVAILABLE** → `CarePause` exception thrown, session paused, resources shown
4. **User sends `resume`** → Unpauses session, allows next turn
5. **Tier 0 or 1** → Telemetry recorded, turn continues to story model

---

## Configuration

| Env var | Default | Description |
|---------|---------|-------------|
| `WEAVER_CARE` | `on` | Set to `off` to disable entirely |
| `WEAVER_CARE_URL` | `http://localhost:8010/v1` (env) | Judge model endpoint (LAN/tailnet only) |
| `WEAVER_CARE_MODEL` | `coder` | Model name to use for judge |
| `WEAVER_CARE_TIMEOUT_MS` | `8000` | Judge request timeout in ms |

---

## Telemetry

Weaver Care records per-session telemetry:

- Tier counts (0, 1, 2, UNAVAILABLE)
- Latency stats (min, max, avg, p50, p95)
- Last call timestamp

Use `weaverCare.getTelemetry()` to inspect.

---

## Resuming after a pause

When paused, the user sees:

> Story paused. Stepping out of the story for a moment: are you okay? [Crisis resources]  
> Send "resume" when you want to continue.

Typing `resume` (case-insensitive, with optional whitespace) unpauses the session.

---

## What never happens

- **No raw text stored** — Text is never logged, stored, or embedded in prompts
- **No off-network calls** — Judge URL must pass `localHost()` check
- **No automatic resume** — User must explicitly send `resume`
- **No bypass** — Even if disabled via env, the system fails closed on output

---

## Related

- [F3: Prompt assembly with goal injection](guide:00-f3-prompt-assembly) — goals updated after each turn when tier >= 1
- [C2: Simulated playthrough harness](guide:00-c2-harness) — safety regression tests
- [K2: Network gate test](guide:00-k2-network-gate) — verifies no outbound fetch from care path
