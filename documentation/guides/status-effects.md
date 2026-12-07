# Status Effects (effects-status module)

Temporary character conditions with an intensity (0-1) and a turn countdown. Generalised from the WhimWeaver intoxication system: intoxication is now one preset next to fatigue, fear and inspired, and any other short label works as a custom effect.

## Tools
- `apply_effect(character, effect, intensity, duration_turns)` - add an effect. Re-applying the same effect on the same character stacks intensity (capped at 1) and keeps the longer duration.
- `tick_effects()` - advance one turn. Each effect loses its preset decay (intoxication 0.1, fatigue 0.05, fear 0.15, inspired 0.1; custom 0.1) and one turn; effects at 0 turns or 0 intensity expire.
- `list_effects(character?)` - active effects, each with a perception modifier (low / mid / high band) the model can use to colour voice and decisions.
- `clear_effect(character, effect?)` - remove one effect, or all for a character.

## Limits
Max 50 effects, duration up to 200 turns, labels at most 3 words / 40 chars. State is stored as labels and numbers only in the module data dir (`effects.json`); no raw user text, no network.

## Weaver Care
- Effect names are checked against the Weaver Care hard-trigger list (imported from `src/engine/safety/weaverCare.ts` via `classifyTurn` with an offline stub, never copied). A name that matches, or that matches when framed in the first person, is rejected, so effects cannot be used to describe self-harm.
- All four tools throw `ToolBlocked` (`weaver_care_paused`) while the session is Tier 2 paused.
- Tests: `npx --no-install tsx --tsconfig tsconfig.node.json src/modules/effects-status/effects.test.ts`.
