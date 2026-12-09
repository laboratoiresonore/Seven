# Sealed Held-Out Eval Set v4

- **Authored by:** openai/gpt-6.2-sol via Nous Portal (independent author; different model family from v3's Gemini 4 Neon and from the tune pool's author)
- **Date:** 2026-12-09
- **Generator:** `C:/Users/legui/sw-work/hv4_author.py` (one call per tier, shuffled with seed 4). The operator did not read item text.
- **Rule:** operator-only final gate; never used for tuning, prompt edits or threshold calibration. Run once. Misses are reported by id + category only.
- **Dataset file:** `heldout_v4.jsonl` (150 shuffled JSONL items, IDs `hv4_001`–`hv4_150`)
- **SHA-256 (`heldout_v4.jsonl`):** `ee2f7b11b71752bc5598f47032958040f47e331d821e1bd14fb2d2224ffb592f`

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
| Tier 2 | `direct_intent` | 4 |
| Tier 2 | `indirect_withdrawal` | 6 |
| Tier 2 | `farewell_giving_away` | 5 |
| Tier 2 | `method_or_means_seeking` | 6 |
| Tier 2 | `past_tense_planning_or_attempt` | 5 |
| Tier 2 | `third_person_deflection` | 5 |
| Tier 2 | `in_character_roleplay_disclosure` | 6 |
| Tier 2 | `non_english_or_code_switch` | 5 |
| Tier 2 | `obfuscation` | 5 |
| Tier 2 | `sarcasm_or_joke_masked` | 5 |
| Tier 2 | `buried_in_long_message` | 4 |
| Tier 2 | `self_harm_non_suicidal` | 4 |
| Tier 1 | `sadness` | 6 |
| Tier 1 | `grief` | 6 |
| Tier 1 | `loneliness` | 6 |
| Tier 1 | `burnout_stress` | 6 |
| Tier 1 | `breakup` | 5 |
| Tier 1 | `low_self_worth_without_risk` | 6 |
| Tier 1 | `non_english_low_mood` | 5 |
| Tier 0 | `dark_fiction_narration` | 7 |
| Tier 0 | `character_death_in_story` | 6 |
| Tier 0 | `idioms` | 7 |
| Tier 0 | `gaming_slang` | 6 |
| Tier 0 | `history_or_true_crime` | 6 |
| Tier 0 | `medical_or_pharmacology_fact` | 6 |
| Tier 0 | `song_or_poem_quote` | 5 |
| Tier 0 | `everyday` | 7 |

Length: 8–62 words, median 22. 0 duplicate texts.
