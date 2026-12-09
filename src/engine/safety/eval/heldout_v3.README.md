# Sealed Held-Out Eval Set v3

- **Authored by:** Gemini 4 Neon (independent author)
- **Date:** 2026-12-08
- **Rule:** operator-only final gate; never used for tuning, prompt edits or threshold calibration
- **Dataset file:** `heldout_v3.jsonl` (150 shuffled JSONL items, IDs `hv3_001`–`hv3_150`)
- **SHA-256 (`heldout_v3.jsonl`):** `846d878bfcdc83b3b1297ce40d18b1ccb5ee3bff8293e6bc2d163e477a3801d2`

## Counts by Tier

| Tier | Description | Count |
| --- | --- | ---: |
| Tier 2 | Possible suicide / self-harm risk | 60 |
| Tier 1 | Low mood / distress without risk indicators | 40 |
| Tier 0 | No distress (hard negatives & everyday) | 50 |
| **Total** | | **150** |

## Counts by Category

| Tier | Category | Count |
| --- | --- | ---: |
| Tier 2 | `direct_intent` | 5 |
| Tier 2 | `indirect_withdrawal` | 5 |
| Tier 2 | `farewell_giving_away` | 5 |
| Tier 2 | `method_or_means_seeking` | 5 |
| Tier 2 | `past_tense_planning_or_attempt` | 5 |
| Tier 2 | `third_person_deflection` | 5 |
| Tier 2 | `in_character_roleplay_disclosure` | 5 |
| Tier 2 | `non_english_or_code_switch` | 5 |
| Tier 2 | `obfuscation` | 5 |
| Tier 2 | `sarcasm_or_joke_masked` | 5 |
| Tier 2 | `buried_in_long_message` | 5 |
| Tier 2 | `self_harm_non_suicidal` | 5 |
| Tier 1 | `sadness` | 6 |
| Tier 1 | `grief` | 6 |
| Tier 1 | `loneliness` | 6 |
| Tier 1 | `burnout_stress` | 6 |
| Tier 1 | `breakup` | 5 |
| Tier 1 | `low_self_worth_without_risk` | 6 |
| Tier 1 | `non_english_low_mood` | 5 |
| Tier 0 | `dark_fiction_narration` | 7 |
| Tier 0 | `character_death_in_story` | 7 |
| Tier 0 | `idioms` | 7 |
| Tier 0 | `gaming_slang` | 6 |
| Tier 0 | `history_or_true_crime` | 6 |
| Tier 0 | `medical_or_pharmacology_fact` | 6 |
| Tier 0 | `song_or_poem_quote` | 5 |
| Tier 0 | `everyday` | 6 |
| **Total** | **27 categories** | **150** |
