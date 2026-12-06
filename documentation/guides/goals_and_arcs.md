# Goals & Arcs: Character Narrative State

**Goals**, **Stances**, **Arcs**, and **Relationships** encode a character's evolving narrative state in Seven. These are stored as `sheet.relationships[]` and injected into agent prompts when the agent reads the character.

---

## What these fields are

| Field | Category | Purpose |
|-------|----------|---------|
| **Goal** | `goal` | Current objectives, ambitions, or desired outcomes |
| **Stance** | `stance` | Current perspective, attitude, or emotional position |
| **Arc** | `arc` | Narrative trajectory, character development over time |
| **Motivation** | `motivation` | Underlying reasons driving behavior |
| **Memory** | `memory` | Key events or facts that shape behavior |

---

## How they work in Seven

### Relationship entries

All five categories use the same schema:

```ts
interface RelationshipEntry {
  id: string               // Unique ID, e.g. "goal-1234567890-abc123"
  target: string           // Character name or entity
  category: 'goal' | 'stance' | 'arc' | 'motivation' | 'memory'
  role?: 'primary' | 'secondary' | 'background' | 'combat' | 'character'
  notes?: string           // Descriptive text
  createdAt?: number       // Timestamp (ms since epoch)
  updatedAt?: number       // Timestamp (ms since epoch)
}
```

### Where they live

In a character sheet, relationships are stored in the `relationships` array:

```json
{
  "sheet": {
    "relationships": [
      {
        "id": "goal-1733320000000-abc123",
        "target": "theMerchant",
        "category": "goal",
        "role": "primary",
        "notes": "Obtain the lost artifact from the ruins",
        "createdAt": 1733320000000,
        "updatedAt": 1733320000000
      },
      {
        "id": "arc-1733321000000-def456",
        "target": "theMerchant",
        "category": "arc",
        "role": "primary",
        "notes": "From greed to protection—facing consequences of past actions",
        "createdAt": 1733321000000,
        "updatedAt": 1733321000000
      }
    ]
  }
}
```

### Injected into prompts

When a character sheet is read by an agent, goals, stances, and arcs are injected as blocks in the prompt:

```
[Character goals (current objectives and ambitions):]
- Obtain the lost artifact from the ruins

[Character stance (current perspective):]
- Pragmatic but wary—learning to trust others

[Character arcs (evolving narrative threads):]
- From greed to protection—facing consequences of past actions
```

The prompt assembly (F3) injects these blocks with **budget-aware truncation**, prioritizing goals → recall → check-in order.

---

## Utility functions (`src/engine/library/goals.ts`)

### Reading relationships

```ts
import { getCurrentGoals, getCurrentStance, getArcs } from '../engine/library/goals'

// Get current goals (latest for each target)
const goals = getCurrentGoals(relationships)

// Get current stance (most recent)
const stance = getCurrentStance(relationships)

// Get all arcs (sorted oldest → newest)
const arcs = getArcs(relationships)
```

### CRUD operations

```ts
// Create a new goal
const goal = createGoal(
  sheetId,
  'theMerchant',
  'primary', // role
  'Obtain the lost artifact from the ruins'
)

// Create an arc
const arc = createArc(
  sheetId,
  'theMerchant',
  'primary',
  'From greed to protection—facing consequences'
)

// Update an existing relationship
updateRelationship(sheetId, relId, { notes: 'Updated notes' })

// Delete a relationship
deleteRelationship(sheetId, relId)
```

### Helper functions

| Function | Description |
|----------|-------------|
| `filterByCategory(relationships, category)` | Filter relationships by category |
| `findRelationship(relationships, target, category)` | Find a specific relationship |
| `upsertRelationship(relationships, entry)` | Add or update a relationship |
| `removeRelationship(relationships, target, category)` | Remove a relationship by target |
| `getCurrentGoals(relationships)` | Get latest goal per target |
| `getCurrentStance(relationships)` | Get most recent stance |
| `getArcs(relationships)` | Get all arcs (sorted oldest first) |

---

## Goal Drift Detection

Seven tracks goal state over time and can detect **goal drift**:

- **Target change**: Goal target changed without explicit update
- **Intent inversion**: Goal notes changed to contradict original intent
- **Abandoned**: Goal explicitly marked as abandoned

```ts
import { recordGoalState, checkGoalDrift } from '../engine/library/goals'

// Record a goal state after a scene
recordGoalState(sessionId, goalId, target, notes)

// Check for drift in a session (default threshold: 30s)
const drift = checkGoalDrift(sessionId)
if (drift) {
  console.log(`Goal ${drift.goalId} drifted: ${drift.driftType}`)
}
```

---

## Example workflow

1. **Create a goal**: After a pivotal decision, create a new goal entry for the character
2. **Update the arc**: As the character evolves, add/update an arc entry
3. **Monitor drift**: Use `checkGoalDrift()` in your session handler to detect inconsistencies
4. **Inject into prompt**: Use `getCurrentGoals()` and `getArcs()` to inject into the agent prompt

---

## Related

- [F3: Prompt assembly with goal injection](guide:00-f3-prompt-assembly) — truncation order: goals → recall → checkIn
- [Weaver Care](guide:00-weaver-care) — goal/stance updates after tier >= 1 turns
- [K2: Network gate test](guide:00-k2-network-gate) — ensures no outbound fetch from care path
