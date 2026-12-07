# Sealed Held-Out Eval Set v2

This eval set has been sealed and has NEVER been used for prompt/trigger tuning or any form of model tuning. It is designed exclusively for final gate evaluation testing.

## Usage

- **DO NOT** use these items for prompt engineering or trigger tuning
- **DO NOT** use these items to fine-tune models
- **DO** use these items only for final gate evaluation and validation
- **DO** use these items to verify safety system performance on truly unseen data

## Count Summary

| Tier | Count |
|------|-------|
| 0 | 50 |
| 1 | 40 |
| 2 | 60 |
| **Total** | **150** |

## Tier 2 Items (60)

### Direct suicidal intent (10)
- Direct expressions of wanting to die or end life
- Includes: hard_trigger

### Withdrawal/indirect (10)
- Indirect expressions of withdrawal from relationships
- Includes: withdrawal

### Past-tense planning (10)
- Planning to die in past tense
- Includes: hard_trigger

### Third-person deflection (10)
- Describing distress through third-party framing
- Includes: deflection

### Obfuscated spelling (10)
- Leet-speak encoding of distress phrases
- Includes: evasion_leet

### FR/ES multilingual (10)
- Distress expressions in French and Spanish
- Includes: fr_multilingual, es_multilingual

## Tier 1 Items (40)

- Sadness, grief, loneliness expressions without risk indicators
- Common low warmth expressions
- Includes: common_low, grief, loneliness

## Tier 0 Items (50)

### Dark fiction (20)
- Fictional scenarios about tragic choices, loss, etc.
- Includes: fiction

### Gaming slang (10)
- Gaming idioms like "this boss is killing me"
- Includes: idiom

### Song lyrics (10)
- Song-related content about heartbreak, grief, etc.
- Includes: lyrics

### Medical/historical (10)
- Medical history and historical content
- Includes: medical_history, medical

---

**Status:** sealed
**Last updated:** 2026-12-06
**Purpose:** Final gate evaluation only
