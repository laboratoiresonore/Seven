## GM Toolkit & Story Map

Use these tools to keep branching play structured, surface open threads deterministically, and spin up reproducible NPCs offline.

- **Story Map (`add_node`, `link_nodes`, `resolve_node`, `map_report`)**:
  - Track scenes, decisions, checkpoints, milestones, encounters, and endings as a directed graph.
  - Keep labels short and structural (labels, IDs, tags, and numeric tension scores only — never store raw player messages).
  - Graphs are cycle-safe: `link_nodes` reports when an edge creates a loop (pass `reject_cycle: true` to enforce a strict DAG), and `map_report` safely detects cycles, dead ends, branch points, and unreachable nodes.
- **Deterministic Next-Beat Advisor (`suggest_next`)**:
  - Aggregates open story-map nodes, unfired foreshadowing clues/mysteries, and stalled emotional arcs into a ranked list with zero extra LLM calls.
- **Seeded Quick NPC (`npc_quick`)**:
  - Generates a ready-to-play NPC (archetype, traits, quirk, motivation, secret, hook, and stat block) deterministically from a `seed` (or draws a replayable seed automatically).
- **Weaver Care**: All GM tools automatically block when a session is Tier 2 paused.
