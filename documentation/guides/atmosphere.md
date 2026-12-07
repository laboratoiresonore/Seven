# Atmosphere module

Port of WhimWeaver's mood-conductor and theme-progression game logic (audio and theme-switch hooks dropped).

Tools
- set_mood(scene?, mood?, intensity): per-scene mood label and intensity 0-1. If mood is omitted it is derived from intensity (peaceful < 0.2 < calm < 0.4 < mysterious < 0.6 < tense < 0.8 < epic).
- get_mood(scene?): mood of a scene, default the current one.
- track_theme(theme, strength?): record a theme at the current beat (the beat counter advances on every set_mood/track_theme).
- theme_report(): per-theme mentions, first/current strength, trend (new/rising/falling/steady), dominant theme, and first-to-latest mood shift.

State is stored per session under dataRoot/atmosphere/<sessionId>.json. Only sanitized short labels and numeric scores are stored (no raw user text). Caps: 100 scenes, 50 themes, 100 beats per theme. All tools return "Weaver Care paused." while a session is Tier 2 paused. No network.

Tests: npx --no-install tsx --tsconfig tsconfig.node.json src/modules/atmosphere/atmosphere.test.ts
