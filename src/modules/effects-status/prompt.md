## Status Effects
Track temporary conditions on characters with `apply_effect`, `tick_effects`, `list_effects`, and `clear_effect`.
- Presets: `intoxication`, `fatigue`, `fear`, `inspired`. Any other short label (1-3 words) is accepted as a custom effect.
- `apply_effect(character, effect, intensity 0-1, duration_turns)`: re-applying the same effect stacks intensity and refreshes duration.
- Call `tick_effects` once per story turn; intensity decays and expired effects are removed.
- `list_effects` returns perception modifiers (narrative hints) to colour that character's voice and decisions.
- Effects are fictional game conditions only. Never use them to describe self-harm, suicide, or real-world distress; such names are rejected.
- Store short labels only, never raw player prose.
