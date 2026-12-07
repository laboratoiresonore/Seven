# Party Dynamics & Roles (`party`)

The **party** module brings WhimWeaver's `party-dynamics` and `role-mapper` logic into Seven as a local, offline-only TypeScript tool module (`src/modules/party/`). It tracks active party membership, pairwise bonds (`alliance`, `rivalry`, `neutral`), group cohesion, and tactical party roles (`tank`, `face`, `scout`, `healer`, `leader`, or concise custom labels).

---

## Tools

| Tool | Purpose | Required Params | Optional Params |
|------|---------|-----------------|-----------------|
| `party_add` | Add a character to the active party | `member` | `role` |
| `party_remove` | Remove a character from the party | `member` | — |
| `set_bond` | Set or update a pairwise bond and strength score | `member_a`, `member_b`, `bond` | `strength` |
| `assign_role` | Assign a core or custom role to a party member | `member`, `role` | `locked` |
| `party_report` | Inspect roster, roles/gaps, bonds, and cohesion | — | `include_prompt_hint` |

### `party_add`

Adds a member by name, ID, or `@sheet:<id>` link. Re-adding an existing member is idempotent and will not duplicate roster entries.

```json
{ "member": "Kestrel", "role": "scout" }
```

### `party_remove`

Removes a member from the active party and clears any non-sheet fallback bonds referencing them. Sheet-backed character relationships remain intact on the character sheet as story history, but are no longer counted toward active party cohesion.

```json
{ "member": "Kestrel" }
```

### `set_bond`

Creates or updates a bond between two active party members:

- `bond`: `"alliance"`, `"rivalry"`, or `"neutral"`
- `strength`: numeric score (`0..100` intensity or signed `-100..100`; defaults to `50` for `alliance`/`rivalry` and `0` for `neutral`)

Bond scores map directly to Seven's `RelationshipEntry` schema (`affinity` in `-100..100` and `stance`):

| Bond | Strength Magnitude | Affinity | Seven Stance |
|------|--------------------|----------|--------------|
| `alliance` | `80..100` | `+80..+100` | `devoted` |
| `alliance` | `40..79` | `+40..+79` | `allied` |
| `alliance` | `0..39` | `0..+39` | `friendly` |
| `neutral` | `0..20` | `-20..+20` | `neutral` |
| `rivalry` | `0..39` | `-39..0` | `wary` |
| `rivalry` | `40..79` | `-79..-40` | `unfriendly` |
| `rivalry` | `80..100` | `-100..-80` | `hostile` |

### `assign_role`

Assigns one of the five core roles (`tank`, `face`, `scout`, `healer`, `leader`) or a concise custom role label (1–3 words, up to 32 characters). Pass `locked: true` to mark the assignment as locked against automatic reassignment.

```json
{ "member": "Lyra", "role": "healer", "locked": true }
```

### `party_report`

Returns a structured summary containing:

- `members`: active roster, assigned roles, lock flags, and whether each member is linked to a Seven character sheet
- `bonds`: all active pairwise bonds, their Seven `stance` and `affinity`, and storage source (`"sheet"` or `"party"`)
- `cohesion`: overall cohesion score (`0.0`–`1.0`), percentage (`0`–`100`), band, and alert flags
- `roles`: standard role distribution, `customRoles`, `missingCoreRoles`, `overlappingRoles`, `unassignedMembers`, and `coverageScore`
- `promptHint` (when `include_prompt_hint: true`): compact narrator tag, e.g. `[PARTY: members=4 | cohesion=78% (united) | bonus=high_cohesion_synergy | gaps=healer]`

---

## Reusing Seven Relationships (`src/engine/relationships.ts`)

Rather than duplicating relationship storage:

1. **Sheet-backed members**: When a party member resolves to a Seven character sheet (`findSheet` / `holdsOf` / `saveHold`), `set_bond` upserts the `RelationshipEntry` directly onto the character's sheet hold via `applyRelationshipUpsert` from `src/engine/relationships.ts` (tagged `["party", "bond:<type>"]`). No duplicate entry is kept in `party.json`.
2. **Pre-existing sheet relationships**: `party_report` reads existing Seven sheet relationships (including relationships converted via `mapWhimweaverRelationship`) between active party members and folds them directly into party cohesion.
3. **Ad-hoc members (no sheet yet)**: When neither member has a Seven character sheet, bonds are stored in `party.json` as standard Seven `RelationshipEntry` records managed through `applyRelationshipUpsert` and `applyRelationshipRemove`.

---

## Cohesion Model

Ported from WhimWeaver `party-dynamics.js` (pure and deterministic, with no DOM or background `setInterval` timers):

- Each bond's `affinity` (`-100..100`) normalizes to `0..1` via `(affinity + 100) / 200`.
- With no active bonds, base cohesion defaults to `0.5` (`steady`).
- Optional temporary event modifiers (e.g. `divine_favor`, `unanimous_decision`, `drama_party_discord`) fade linearly over 5 minutes (`300_000 ms`).
- Thresholds:
  - **`< 0.30` (`fracturing`)**: sets `dramaAlert: true` — signals escalating party discord.
  - **`0.30`–`0.70` (`steady`)**: balanced party dynamics.
  - **`> 0.70` (`united`)**: sets `enhancedSynergy: true` — signals strong unity and amplified teamwork/aid.
- `applyCohesionDecay(bonds, decayRate)` provides pure passive drift back toward neutral without background timers.

---

## Weaver Care & Offline Safety

- **Tier 2 pause gate**: Every tool checks `isPaused(ctx.sessionId)` from `src/engine/safety/weaverCare.ts` before executing and throws `ToolBlocked(..., 'weaver_care_paused')` whenever the session is paused.
- **No raw user text persisted**: Only sanitized short labels (member names, role labels, modifier tags), IDs, and numeric scores are persisted. `notes` is always empty (`""`), `secret` is never written, and multi-sentence prose is rejected in role/name parameters.
- **Offline / Steam Deck ready**: Zero network calls, zero DOM/browser dependencies, local storage only.
