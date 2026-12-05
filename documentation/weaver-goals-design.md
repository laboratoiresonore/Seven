# Weaver Care Goals & Memory Layer as Seven Kinds

## Overview

This document describes how character **goals**, **stances**, **arcs**, and **memories** are represented as Seven Kinds, how they map to the whimsweaver state management, and how the Weaver Care system enforces tiered safety without storing raw Tier1/Tier2 distress text.

---

## Core Concepts

### Seven Kinds Primer

A **kind** in Seven is a type of thing in the library: pages, files, chats, agents, skills, thoughts, memories, sheets (characters), etc. Every entry belongs to a kind, and kinds know how to:

- Search and resolve entries
- Read, line, card, and full text for agents
- Export to markdown/json
- Pack/unpack for portable picture carries
- Show in screens, chat, stage, and boards

The **sheet** kind (`kind: 'sheet'`) represents characters: named fields of text, D&D stats, relationships, and story logs.

### Character State in Seven

A character's state is stored as a **sheet entry** (`data.pages` with `type: 'sheet'`). The sheet kind provides:

- `fields(id)` → structured text fields (name, description, role, age, etc.)
- `relations.list(id)` → array of relationships (role, stance, category, notes)
- `full(id)` → complete markdown read for agents

---

## Goals, Stances, Arcs as Relationships

### Why Relationships?

In Seven, **relationships** are the natural structure for character-to-character or character-to-concept connections with metadata (role, stance, category, notes). Goals, stances, and arcs are all **persistent character-specific relationships** to abstract concepts (e.g., "Aim to become a master swordsman", "Current stance: defensive", "Character arc: from selfish to selfless").

### Schema

Each relationship record is a JSON object:

```typescript
interface RelationshipEntry {
  id: string                 // UUID or auto-increment
  target: string             // The goal/arc/concept name
  role?: string              // e.g., "primary", "secondary", "background"
  category?: string          // e.g., "goal", "arc", "stance", "motivation"
  notes?: string             // brief description or context
  createdAt?: number         // timestamp
  updatedAt?: number         // timestamp
}
```

### Goal Record Example

```json
{
  "id": "g1",
  "target": "Becoming a master swordsman",
  "role": "primary",
  "category": "goal",
  "notes": "Needs to defeat the warlord to prove worth",
  "createdAt": 1700000000000,
  "updatedAt": 1700000000000
}
```

### Stance Record Example

```json
{
  "id": "s1",
  "target": "Defensive",
  "role": "combat",
  "category": "stance",
  "notes": "Shield up, watch for openings",
  "createdAt": 1700000000000,
  "updatedAt": 1700000000000
}
```

### Arc Record Example

```json
{
  "id": "a1",
  "target": "From selfish to selfless",
  "role": "character",
  "category": "arc",
  "notes": "Learning to put the group first",
  "createdAt": 1700000000000,
  "updatedAt": 1700000000000
}
```

---

## Memory Layer

### Memory as Relationships or Separate Kind?

Memories can be stored two ways:

1. **As relationships** (`category: 'memory'`) — when memories are to character-concept pairs
2. **As a new `memory` kind** (existing in `agents.ts`) — for agent-specific persistent memories

For character goals/stances/arcs, **relationships are the right structure** because they:
- Link to specific targets (goals/arcs)
- Allow role/category qualifiers
- Are already part of the sheet kind's schema

### Zero-Leak Rule for Tier1/Tier2

The **zero-leak rule** means raw Tier1/Tier2 distress text is NEVER stored on disk. Instead:

| Tier | Trigger | Storage |
|------|---------|---------|
| **Tier0** | Normal conversation | None |
| **Tier1** | Common low (warmth) | Only **aggregated** state: `{"mood": "low", "count": 3, "last": 1700000000}` |
| **Tier2** | Crisis candidate | **None** — only temporary verification overlay state, cleared immediately after verification |

### Mapping to Whimweaver mainStoryV2.py

The whimsweaver state management (Python) uses:

- `mainStoryV2.py` → tracks story state, user warmth tier, and character arcs
- `tier_classifier.py` → classifies user messages into Tiers 0/1/2
- `tier_2_verification.py` → runs verification before firing Tier2 referral

The Seven mapping:

| whimsweaver Concept | Seven Representation |
|---------------------|---------------------|
| `userWarmthTier` | **Inferred from recent turns** (no stored state) |
| `characterGoals` | `sheet.relationships` where `category: 'goal'` |
| `characterStance` | `sheet.relationships` where `category: 'stance'` |
| `characterArc` | `sheet.relationships` where `category: 'arc'` |
| `storyState` | `sheet.storyLog` (existing field) |
| `lastBeatUpdate` | `sheet.updatedAt` (every write) |
| `tier1WarmthForward` | **No stored flag** — inferred when `tier === 1`, then injects standing prompt |
| `tier2VerificationOverlay` | **Engine overlay** (not disk-stored) — `scene_frozen: true`, `void_overlay: true` |

---

## Update Cadence per Beat

### How Goals Update

1. **Each chat turn**, the system reads `sheet.relationships` to find goals/arcs/stances
2. **After the Weaver speaks**, the agent decides if a goal was advanced or needs update
3. **On explicit update**, `sheet_write` tool modifies the relationships array
4. **No beat-specific state** is stored — goals are always current

### Cadence Logic (Pseudo)

```javascript
// Pseudo-code for beat-level processing
function onBeatEnd(sheetId, recentTurns) {
  // Read current relationships
  const relationships = sheetRelations(sheetId)
  
  // Filter by category
  const goals = relationships.filter(r => r.category === 'goal')
  const arcs = relationships.filter(r => r.category === 'arc')
  const stances = relationships.filter(r => r.category === 'stance')
  
  // Check if goal arc was advanced
  const goalAdvance = detectGoalAdvance(recentTurns, goals)
  
  if (goalAdvance) {
    // Update relationship notes with progress
    const updated = relationships.map(r => {
      if (r.id === goalAdvance.relId) {
        return { ...r, notes: goalAdvance.newNotes, updatedAt: Date.now() }
      }
      return r
    })
    setSheetRelationships(sheetId, updated)
  }
  
  // Check if stance needs change
  const stanceChange = detectStanceChange(recentTurns, stances)
  if (stanceChange) {
    // Add new stance, mark old as historical
    const newStance = {
      id: uuid(),
      target: stanceChange.newStance,
      category: 'stance',
      role: stanceChange.role,
      notes: `Changed from ${stanceChange.oldStance}`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
    setSheetRelationships(sheetId, [...relationships, newStance])
  }
}
```

### Tier 1/2 State

**Tier1** (common low) — no stored state. The standing prompt is injected at runtime when `tier === 1`. The Weaver becomes "warmth-forward" for that turn only.

**Tier2** (crisis) — **never stored on disk**. When detection happens:
1. `scene_frozen: true` (overlay state)
2. Weaver asks "was that you, or the character"
3. Resolution: resume scene / offer Tier1 / fire referral
4. Overlay cleared immediately

No raw text stored anywhere.

---

## Tool Grammar Integration

The Seven tool grammar maps naturally to the relationship schema:

| Tool | Action | Mapping |
|------|--------|---------|
| `sheet_write` | Update sheet | Modifies `relationships[]` for goals/arcs/stances |
| `character_set_state` | Update character state | Sets `where`, `doing`, `goal`, `mood` on sheet data |
| `character_learn_event` | Add story event | Appends to `sheet.storyLog[]` |
| `update_stats` / `update_proficiencies` | D&D stats | Modifies `data.stats` fields |

### Example: Goal Update via sheet_write

```typescript
// In sheet_write handler
function updateSheet(sheetId, updates) {
  const sheet = getSheet(sheetId)
  
  // If relationship updates are present
  if (updates.relationships) {
    // Merge new relationships, overwriting by target+category
    const existing = sheet.relationships || []
    const updated = mergeRelationships(existing, updates.relationships)
    sheet.relationships = updated
  }
  
  // ... other updates
  writeSheet(sheet)
}
```

---

## Zero-Leak Implementation

### Tier1 Aggregation (No Raw Text)

Instead of storing "user said they had a bad day", store:

```typescript
interface Tier1State {
  mood: 'low' | 'stressed' | 'tired' | 'lonely' | 'deflated'
  count: number              // How many turns in this mood
  lastBeat: number           // Timestamp of last detection
  summary: string            // One-line summary of pattern
}
```

### Tier2 Detection Flow

1. **Hard trigger** (phrase match) → candidate
2. **Contextual confluence** (multiple cues over turns) → candidate
3. **Verification overlay** (engine state, not disk) → freeze scene
4. **Weaver asks** → "was that you or the character"
5. **Resolution** → clear overlay, act on outcome

**No raw user text stored anywhere.**

---

## File Structure

```
documentation/
└── weaver-goals-design.md       (this file)

src/engine/
└── library/
    └── defs/
        └── content.ts           (sheetKind definition)
```

### Schema Stub (TypeScript)

```typescript
// In src/engine/library/defs/content.ts (or new file: goals.ts)

export interface GoalEntry {
  id: string
  target: string
  category: 'goal' | 'stance' | 'arc' | 'motivation'
  role?: string
  notes?: string
  createdAt?: number
  updatedAt?: number
}

export const GOAL_KIND = 'goal'
export const STANCE_KIND = 'stance'
export const ARC_KIND = 'arc'

export const goalKind: Kind = {
  kind: GOAL_KIND,
  label: 'Goal',
  plural: 'Goals',
  icon: 'bullseye',
  description: 'character objectives and ambitions',
  parts: [],
  actions: ['add_goal', 'update_goal', 'remove_goal'],
  available: () => true,
  search: (query, limit) => goalSearch(query, limit),
  resolve: (ref) => findGoal(ref),
  line: (id) => goalLine(id),
  card: (id, ctx) => goalCard(id, ctx),
  full: (id) => goalFull(id),
  remove: (id) => deleteGoal(id),
  rename: (id, name) => renameGoal(id, name)
}

// Same pattern for stanceKind, arcKind, motivationKind...
```

---

## Design Decisions

### Why Relationships Over New Kinds?

| Factor | Relationships | New Kind |
|--------|---------------|----------|
| **Storage** | Already part of sheet | Separate store |
| **Queries** | Filter by category | Full kind search |
| **Linking** | Link to goal name in chat | `@goal:Name` |
| **Export** | Included in sheet export | Separate export |
| **Agents** | Read via `sheet.relationships` | Separate `@goal:` link |

**Decision**: Relationships are the right fit because goals/stances/arcs are inherently **part of a character**, not standalone entities.

### Why No Disk Storage of Tier1/Tier2?

| Risk | Mitigation |
|------|------------|
| **Raw text leak** | Never store user messages; only aggregate mood state |
| **Tier2 referral leak** | Engine overlay state, not disk |
| **Agent prompt leak** | Standing prompt injected at runtime |

### Why Not Store Tier1 Mood on Sheet?

- Sheet is for **character**, not **user state**
- User warmth is **session-scoped**, not character-scoped
- Multiple users may share a character sheet

**Decision**: Mood is inferred per-session from recent turns.

---

## Verification

```bash
npm run typecheck
npm run typecheck:node
npm run typecheck:web
```

Typecheck should pass with no errors.

---

## Migration Path

1. **Phase 1** (this design): Document mapping, add schema stubs
2. **Phase 2**: Implement `goalKind`, `stanceKind`, `arcKind` with store
3. **Phase 3**: Add `character_set_state` tool to update goals/arcs
4. **Phase 4**: Add beat-level goal advancement logic

---

## References

- **Whimweaver** (Python): `app/core/whimweaver/tier_classifier.py`, `tier_2_verification.py`, `mainStoryV2.py`
- **Weaver Care** (TS): `src/engine/safety/weaverCare.ts`
- **Seven Kinds**: `documentation/kinds/kinds.md`, `src/engine/library/defs/types.ts`
- **Sheet Kind**: `src/engine/library/defs/content.ts:447-502`
- **Relationships**: `sheet.relationships` array in sheet schema
