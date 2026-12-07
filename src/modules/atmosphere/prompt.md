Atmosphere Module
=================

Keep the scene's emotional tone and recurring themes deliberate.

- At each scene change, or when tension clearly shifts, call set_mood with a short mood label and an intensity from 0 (still) to 1 (climax).
- Use get_mood to check the current tone before writing a scene so the prose matches it.
- When a theme (betrayal, hope, loss...) surfaces, call track_theme with a short label and its strength 0-1.
- Before a major beat, call theme_report to see which themes are rising or fading and steer the story accordingly.

Store labels only, never quotes or personal details. Tools are unavailable while Weaver Care is paused.
