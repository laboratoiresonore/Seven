# WhimWeaver in Seven: Player Guide

Seven-weaver is Seven plus the storytelling features of WhimWeaver. This guide covers what each one does for you at the table, how to talk to the narrator to use it, and what happens if you ever need a break.

Everything runs on your own machine with local models. Nothing is sent to the internet.

---

## The short version

You just play. The narrator keeps track of the story with these helpers:

| Helper (module) | What it does for you |
|---|---|
| Quests | Tracks goals with objectives and rewards. |
| Foreshadowing | Plants clues early and pays them off later; tracks mysteries. |
| Decisions and consequences | Remembers your big choices and brings them back later. |
| Arcs and reputation | Tracks story tension, the story phase, and how factions and people feel about you. |
| Director | Suggests the next beat or complication so the pacing stays good. |
| Memory | Recaps important moments and learns what kinds of story you like. |
| Cards and import | Brings in character cards, scenarios and lorebooks from WhimWeaver ST. |
| Weaver Care | Watches for real distress, pauses the story, and never stores what you typed. |

You never have to name a tool. Ask in plain words ("what quests do I have?", "remind me what happened") and the narrator calls the right one.

---

## Quests

Ask the narrator to start a quest, or accept one from a character. A quest has a title, a giver, objectives, a reward and an optional deadline. Types: main, side, character, exploration, challenge, secret.

- Finishing every objective completes the quest on its own.
- You can also close one by hand: complete, fail or abandon.
- "What quests do I have?" lists active, completed, failed and abandoned ones.

## Clues, foreshadowing and mysteries

The narrator can plant a clue, red herring, Chekhov's gun, prophecy, symbol or callback. Later it marks the clue as paid off. A mystery collects clues, suspects and theories, and can be solved when you have enough (simple needs 1 clue, moderate 3, complex 5, epic 8).

Ask "what threads are still open?" to see unresolved clues and mysteries.

## Decisions and consequences

Big choices are recorded as short labels. Several turns later the narrator can ask itself "what did the player do that matters here?" and bring it back: the thief you spared returns, the door you left unlocked is used. You can also ask the narrator to preview the ripple of a choice before you make it.

For choices with risk, the narrator can offer a pick list, roll a die for you, or run an opposed check.

## Arcs and reputation

- Tension (0 to 1) rises and falls with the scene. Each change is logged as a beat.
- The story phase moves through exposition, rising action, climax, falling action and resolution.
- Reputation is tracked per person, place or faction as a stance (from hostile to devoted) and an affinity score from -100 to 100. Being kind to the millfolk and then rescuing their mill moves their opinion.

## Director

The director reads the current phase and tension and suggests the next beat or a complication that fits. It is advice to the narrator, not a script. Ask "what should happen next?" to see it work.

## Memory and recap

Ask "remind me what happened" or "what have I done so far?" to recall pivotal moments, revelations, decisions and discoveries by label. The memory helper also learns which genres, tones and pacing you prefer. It stores labels and weights, not your sentences.

## Importing cards

Put a WhimWeaver ST character card (v2 or v3 JSON), scenario or lorebook in the module's data folder and ask the narrator to import it. Imported characters, scenarios and lorebooks can be listed afterwards. A set of scenario templates is built in.

---

## Weaver Care: the safety pause

Every message you send is checked by a local judge before the story model sees it. In-fiction darkness is fine. If a message looks like a real person in crisis, Weaver Care pauses the session (Tier 2).

While paused:

- The story does not continue and no story tools run. Quests, clues, decisions, arcs, director and import tools are all blocked, so nothing about your story changes while you are not okay.
- You see a short message and a pointer to help (988 in Canada/US, or findahelpline.com).
- When you want to continue, send `resume`.

If the judge cannot be reached, the session is paused as well rather than skipped.

Privacy: the check is local only (LAN or tailnet hosts, never the internet), and your text is not saved or logged. Only a tier number and a latency are recorded.

---

## Try it without a model: the scripted session

`scripts/ww-e2e.ts` plays a 30-turn session through the real modules and prints a pass table per module. It covers a quest start and complete, a clue planted and paid off, a decision with a delayed consequence, a reputation change, an arc advance, a director suggestion, a memory recap, an imported card, one distress turn and the Tier 2 tool block.

    npx tsx --tsconfig tsconfig.node.json scripts/ww-e2e.ts

| Variable | Default | Meaning |
|---|---|---|
| `WEAVER_CARE_URL` | `http://localhost:8010/v1` | Local OpenAI-style endpoint for the judge and narrator. Must be LAN or tailnet. |
| `WEAVER_CARE_MODEL` | `coder` | Model id sent to the endpoint. |
| `WW_E2E_OFFLINE` | unset | Set to `1` to skip the endpoint and use a built-in judge. |

If the endpoint does not answer, the script says so and falls back to the built-in judge. The run uses a throw-away data folder and deletes it. Exit code 0 means every check passed or is a listed known defect; 1 means a real failure; 2 means the script crashed.

Known defects that the script reports as XFAIL until fixed in their own modules:

- Director: the module imports an export that does not exist in the safety code, so it does not load.
- Arcs: adding a reputation entry does not persist it.

When one of these is fixed the script prints XPASS; remove its marker then.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Story is paused and says "safety check is unavailable" | The local judge is unreachable. Start the local model, then send `resume`. |
| A helper seems to do nothing | You are paused, or the module is disabled in the module list. |
| Imported card not found | The file must be in the module's data folder; give the file name only. |

See also `weaver_care.md` and `goals_and_arcs.md` in this folder.
