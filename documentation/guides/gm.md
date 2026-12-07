# GM Module (`src/modules/gm`)

The `gm` module provides offline, deterministic Game Master utilities for Seven, porting and unifying the core logic of WhimWeaver's `story-map`, `narrative-advisor`, and `dm-toolkit` synergies into Seven's TypeScript module architecture.

---

## Design Principles

- **Offline & deterministic**: Zero network calls and zero LLM invocations. `suggest_next` ranks threads by deterministic scoring rules and `npc_quick` generates repeatable NPCs from a seed.
- **Cycle-safe graph model**: The branching story map supports arbitrary directed graphs (including hub loops and self-loops) while guaranteeing `O(V + E)` termination in reachability, cycle detection, dead-end detection, and report rendering.
- **Weaver Care compliant**:
  - Every tool checks `isPaused(ctx.sessionId)` from `src/engine/safety/weaverCare.ts` and throws `ToolBlocked` while a session is Tier 2 paused.
  - Persisted storage stores only sanitized IDs, short labels (`<= 64` chars), enums, tag slugs, timestamps, and numeric scores — never raw user prose or transcripts.
- **Strict module boundaries**: Reads from `src/modules/foreshadow` and `src/modules/arcs` exclusively through their exported APIs without modifying those modules.

---

## Tool Catalog

| Tool | Purpose | Key Parameters |
|------|---------|----------------|
| `add_node` | Add (or update with `update: true`) a node on the story map | `label` (required), `id`, `kind`, `status`, `tension`, `tags`, `is_root`, `update` |
| `link_nodes` | Link `from -> to` with a short branch label; reports `createsCycle` | `from`, `to` (required), `label`, `weight`, `reject_cycle` |
| `resolve_node` | Change a node's status (`open`, `active`, `resolved`, `abandoned`) | `id` (required), `status` |
| `map_report` | Cycle-safe graph analysis + Mermaid flowchart | `start_id` (optional) |
| `suggest_next` | Ranked next-beat suggestions across map, foreshadowing, and arcs | `limit` (1–20), `stall_window` (2–20) |
| `npc_quick` | Seeded quick-NPC generator with optional RPG stat block | `seed`, `role`, `genre`, `include_stats`, `format` |

---

## Branching Story Map (`graph.ts`)

### Node schema

```ts
type NodeKind = 'scene' | 'decision' | 'checkpoint' | 'milestone' | 'encounter' | 'ending'
type NodeStatus = 'open' | 'active' | 'resolved' | 'abandoned'

interface StoryNode {
  id: string         // sanitized lowercase slug (<= 40 chars)
  label: string      // sanitized single-line label (<= 64 chars)
  kind: NodeKind
  status: NodeStatus
  tension?: number   // optional 0..1 score
  tags: string[]     // up to 8 short slug tags
  createdAt: number
  updatedAt: number
}
```

### Cycle safety

- `linkNodes()` runs an iterative BFS (`findPath`) to detect whether adding `from -> to` creates a cycle and returns `{ createsCycle, cyclePath }`. Passing `rejectCycle: true` (or `reject_cycle: true` in the tool) enforces a strict DAG.
- `detectCycles()` uses iterative 3-color DFS (`0 = unvisited`, `1 = active stack`, `2 = done`) with canonical cycle deduplication, guaranteeing termination in `O(V + E)` even on graphs with self-loops or intersecting cycles.
- `buildMapReport()` runs cycle-safe BFS from `rootId` to compute `reachableIds`, `unreachableIds`, `unresolvedIds`, `deadEndIds`, `endingIds`, `branchPoints`, `cycles`, `maxDepth`, and a Mermaid `flowchart LR` representation.

---

## Cross-Module `suggest_next` (`suggest.ts`, `integrations.ts`)

`suggest_next` combines three deterministic signal sources and sorts results by `priority DESC`, `source` order (`story_map` -> `foreshadow` -> `arcs`), then `id ASC`:

1. **Story Map (`story_map`)**:
   - Unresolved dead-end nodes (`dead_end_node`, priority 80–100)
   - Active nodes (`active_node`, priority 76–95)
   - Unreachable orphan nodes (`unreachable_node`, priority 72)
   - Open branch nodes (`open_node`, priority 62–90)
2. **Foreshadowing & Mysteries (`src/modules/foreshadow`)**:
   - Checks for a direct exported reader function first; otherwise invokes the exported `default` module factory's read-only tools (`get_planted_foreshadowing`, `get_active_mysteries`).
   - Surfaces solvable mysteries (`solvable_mystery`, priority 92), Chekhov's guns / prophecies (priority 84–86), clues / callbacks (priority 74–78), and active mysteries (priority 70).
3. **Stalled Arcs (`src/modules/arcs`)**:
   - Reads arc state and recent beats exclusively through exported `ARC_TOOLS` (`arcs_get_state`, `arcs_get_beats`).
   - Flags four stall conditions in non-resolution phases:
     - `unresolved_climax` (priority 85): high tension (`>= 0.8`) or climax phase with `>= 2` beats
     - `flat_tension` (priority 82): last `stall_window` beats stayed within `0.05` tension span
     - `stale_beat` (priority 75): latest beat older than `staleAfterMs` (default 30 min)
     - `no_beats` (priority 58): 0 beats recorded in a non-resolution phase

When no open threads exist across any source, `suggest_next` returns a deterministic baseline `seed_story` fallback suggestion.

---

## Seeded Quick NPC (`npc.ts`)

`generateQuickNpc()` produces a complete NPC profile (ID, replayable seed, name, genre, role, archetype, disposition, 2 distinct traits, quirk, motivation, secret, adventure hook, and optional D&D-style stat block):

- **Seeded mode**: hashes `seed|genre|role` with 32-bit FNV-1a into a Mulberry32 PRNG. Identical inputs always produce byte-for-byte identical output.
- **Unseeded mode**: generates a human-readable seed (e.g. `ember-raven-4821`) using `drawn()` from Seven's `@shared/random`, then runs the seeded pipeline so the returned `seed` can replay the exact NPC later.

---

## Verification

```bash
npx --no-install tsc --noEmit -p tsconfig.node.json --composite false 2>&1 | grep -c 'src/modules/gm/'
npx --no-install tsx --tsconfig tsconfig.node.json src/modules/gm/gm.test.ts
```
