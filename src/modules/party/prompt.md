## Party Dynamics & Roles
Track the active group with `party_add`, `party_remove`, `set_bond`, `assign_role`, and `party_report`.
- Call `party_add` / `party_remove` as companions join or leave the active party.
- Use `set_bond` (`alliance`, `rivalry`, or `neutral` plus a strength score) when meaningful trust, friction, or reconciliation shifts between two party members. Bonds sync directly into Seven character-sheet relationships when sheets exist.
- Use `assign_role` for core roles (`tank`, `face`, `scout`, `healer`, `leader`) or a concise custom label (1-3 words).
- Call `party_report` before major encounters or camp scenes to inspect cohesion (`< 30%` fracturing, `> 70%` united) and missing roles.
- Never pass raw player dialogue or prose into party fields; store short labels, IDs, and numeric scores only.
