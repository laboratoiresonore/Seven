# WhimWeaver to Seven Module Port Map

**Document:** inventory + port plan for WhimWeaver → Seven  
**Version:** 2026-12-06  
**Branch:** weaver-care  
**Parent task:** t_2cc2a05b  
**Child tasks:** WW1–WW9 (see `documentation/weaver-goals-design.md`)

---

## 1. WhimWeaver Modules Inventory

### 1.1 Core Modules (17 files)

| File | Purpose | State | Port Target |
|------|---------|-------|-------------|
| `modules/index.js` | Module registry, hub API | Already ported (`src/engine/relationships/whimweaverMap.ts`) | — |
| `modules/quest-engine.js` | Quest tracking (active/completed), objectives, rewards | WW1 pending | `src/modules/quest/` |
| `modules/legend-reputation.js` | Legend tiers, reputation per faction/place, renown, titles | WW5 pending | `src/modules/renown/` |
| `modules/deity-activity.js` | Deity autonomous activity feed (blessings, warnings, interventions) | WW5 pending (in `renown`) | — |
| `modules/foreshadowing-mystery.js` | Clues, red herrings, Chekhov's gun, mysteries, payoff tracking | WW3 pending | `src/modules/foreshadow/` |
| `modules/emotional-arc.js` | Tension, valence/arousal, story arc phases, emotional beats | WW6 pending | `src/modules/arc/` |
| `modules/relationship-browser.js` | Relationship types, chemistry phases, affinity tracking | WW7 pending | `src/modules/relations/` |
| `modules/memory-replay.js` | Browse replay significant story memories | WW2 pending | `src/modules/memory/` |
| `modules/pillar-harvester.js` | Auto-detect Six Pillars (WORSHIP, WOUNDS, INEVITABILITY, BEAUTY_TRIGGERS, SELF_MYTHS, TRUTH_THRESHOLD) | WW4 pending | `src/modules/pillars/` |
| `modules/predictive-improv.js` | Shadow blocs (pre-generated next moments), improv state, creativity scoring | — | No direct port – engine-level |
| `modules/preference-harvester.js` | Extract player preferences, habits, flavor | — | No direct port – LLM prompting |
| `modules/llm-optimizer.js` | Prompt tuning, template management, model selection | — | No direct port – Seven uses native prompts |
| `modules/weaver-intelligence.js` | Core intelligence orchestration, task routing | — | No direct port – Seven's engine handles orchestration |
| `modules/story-import.js` | Import ST cards/scenarios/lorebooks | WW8 pending | `src/modules/ww-import/` |
| `modules/decision-propagation.js` | Chain decisions to downstream outcomes | — | No direct port – Seven's engine handles decision propagation |
| `modules/rpc-harvester.js` | RPC data aggregation (deprecated) | — | Deprecated |
| `modules/ripple-effect.js` | Consequence propagation through relationships | WW4 pending (merged with pillars) | — |

### 1.2 Features (17 files)

| File | Purpose | State | Port Target |
|------|---------|-------|-------------|
| `features/weaver-integration.js` | Bridge between ST hub-websocket and WhimWeaver | Already ported (`whimweaverMap.ts`) | — |
| `features/audio-system.js` | Audio cues, sound effects, music triggers | — | No direct port (Seven uses native audio) |
| `features/character-browser.js` | Browse characters, profiles, stats | — | No direct port – Seven uses character engine |
| `features/companion-party.js` | Party composition, member management | — | No direct port – Seven uses actor engine |
| `features/divine-attunement.js` | Deity favor tracking (setting-dependent) | WW5 pending (in `renown`) | — |
| `features/liminal-viewer.js` | Liminal spaces visualization | — | No direct port |
| `features/memory-rag.js` | RAG over memory, context injection | — | No direct port – Seven uses embedding/vector search |
| `features/message-styler.js` | Message formatting, roleplay markers | — | No direct port – Seven uses native formatting |
| `features/particle-system.js` | Particle effects, visual feedback | — | No direct port |
| `features/profile-pillars.js` | Profile six pillars (same as `pillar-harvester`) | WW4 pending | `src/modules/pillars/` |
| `features/progress-indicator.js` | Progress bars, status indicators | — | No direct port |
| `features/scenario-launcher.js` | Launch scenarios from library | WW8 pending (in `ww-import`) | — |
| `features/st-deep-hooks.js` | ST deep hooks (pre/post chat, turn markers) | Already ported | — |
| `features/theme-animations.js` | CSS animations, visual transitions | — | No direct port |
| `features/theme-engine.js` | Theme configuration (colors, fonts) | — | No direct port |
| `features/video-avatar.js` | Video avatar support | — | No direct port |
| `features/whimweaver-bridge.js` | Bridge to SillyTavern UI (hub-websocket) | Already ported | — |

### 1.3 Synergies (24 files)

| File | Purpose | State | Port Target |
|------|---------|-------|-------------|
| `synergies/agentic-intelligence.js` | Agentic task scheduling, autonomous actions | — | No direct port – Seven's engine handles autonomy |
| `synergies/automation-bridge.js` | Automate repetitive tasks | — | No direct port |
| `synergies/backend-proxy.js` | Backend API proxy | Already ported | — |
| `synergies/character-deep.js` | Deep character profile injection | — | No direct port – Seven uses native character engine |
| `synergies/comfyui-bridge.js` | ComfyUI image generation bridge | — | No direct port – Seven uses native image gen |
| `synergies/deep-thinking.js` | Extended LLM reasoning chains | — | No direct port – Seven uses native reasoning |
| `synergies/dm-toolkit.js` | DM tools, world-building helpers | — | No direct port – Seven uses native tools |
| `synergies/export-system.js` | Export scenarios, lorebooks, characters | WW8 pending (in `ww-import`) | — |
| `synergies/external-bridge.js` | External API integration (webhooks, web search) | — | No direct port |
| `synergies/game-layer.js` | Game-layer integration (d20, RPG systems) | — | No direct port – Seven uses native dice/cha |
| `synergies/intoxication-system.js` | Intoxication state, effects tracking | — | No direct port |
| `synergies/lore-bridge.js` | Lorebook → Seven integration | WW8 pending (in `ww-import`) | — |
| `synergies/mood-conductor.js` | Mood layer, emotional atmosphere | — | No direct port |
| `synergies/multiplayer-bridge.js` | Multiplayer synchronization | — | No direct port |
| `synergies/narrative-advisor.js` | Narrative coaching, plot suggestions | — | No direct port – Seven's engine handles this |
| `synergies/party-dynamics.js` | Party relationships, alliances, rivalries | — | No direct port – Seven uses actor engine |
| `synergies/role-mapper.js` | Role assignment, character roles | — | No direct port |
| `synergies/scenario-forge.js` | Scenario generation from templates | WW8 pending (in `ww-import`) | — |
| `synergies/story-map.js` | Story map, branching paths, plot nodes | — | No direct port – Seven uses Storyteller templates |
| `synergies/theme-progression.js` | Theme evolution over story arc | — | No direct port |
| `synergies/visual-narrator.js` | Visual narrative, scene composition | — | No direct port – Seven uses native image gen |
| `synergies/visual-pipeline.js` | Image generation pipeline | — | No direct port – Seven uses native image gen |
| `synergies/voice-herald.js` | Voice narration, TTS | — | No direct port – Seven uses native TTS |
| `synergies/world-memory.js` | World memory, persistent context | — | No direct port – Seven uses world memory |

### 1.4 UI (5 files)

| File | Purpose | State | Port Target |
|------|---------|-------|-------------|
| `ui/command-center.js` | Command palette, hotkeys | — | No direct port – Seven uses native commands |
| `ui/quick-bar.js` | Quick action bar | — | No direct port |
| `ui/status-hud.js` | Status overlay (health, mana, etc.) | — | No direct port – Seven uses native HUD |
| `ui/suggestion-bar.js` | Suggestion bar (next actions) | — | No direct port – Seven uses native suggestions |
| `ui/weaver-steward.js` | Weaver steward (settings, help) | — | No direct port |

---

## 2. Porting Strategy

### 2.1 Mapping Summary

| WW Module / Feature | Seven Equivalent | Status |
|---------------------|------------------|--------|
| `modules/index.js` | `whimweaverMap.ts` | ✅ Done |
| `features/weaver-integration.js` | `whimweaverMap.ts` bridge | ✅ Done |
| `features/st-deep-hooks.js` | `weaver-care.ts` hooks | ✅ Done |
| `synergies/backend-proxy.js` | `weaver-care.ts` proxy | ✅ Done |
| `modules/quest-engine.js` | `src/modules/quest/` | WW1 pending |
| `modules/memory-replay.js` | `src/modules/memory/` | WW2 pending |
| `modules/foreshadowing-mystery.js` | `src/modules/foreshadow/` | WW3 pending |
| `modules/pillar-harvester.js` | `src/modules/pillars/` | WW4 pending |
| `modules/legend-reputation.js` + `features/divine-attunement.js` | `src/modules/renown/` | WW5 pending |
| `modules/emotional-arc.js` | `src/modules/arc/` | WW6 pending |
| `modules/relationship-browser.js` | `src/modules/relations/` | WW7 pending |
| `modules/story-import.js` + `synergies/scenario-forge.js` + `features/scenario-launcher.js` | `src/modules/ww-import/` | WW8 pending |
| **Integration** | `scripts/ww-e2e.ts` + `docs/guides/whimweaver.md` | WW9 pending |

### 2.2 Non-Ported Components (Intentional)

- **ST UI/DOM/hub-websocket code:** Dropped entirely — Seven has its own UI (nexus.html, etc.)
- **LocalStorage persistence:** Replaced by Seven's database layer (`src/engine/db/`)
- **Backend API calls:** Replaced by Seven's tool/kind model (local, no network)
- **Auto-generated shadow blocs/improv:** Handled by Seven's engine (no pre-generation needed)
- **LLM optimizer/prompt tuning:** Seven uses native prompt templates
- **Deity autonomy:** Handled by Seven's engine (agent roles, autonomous action hooks)
- **Narrative advisor/plot suggestions:** Handled by Seven's engine (story beats, arc phases)

---

## 3. Porting Dependencies (WW1–WW9)

| Task | Title | Status | Dependencies |
|------|-------|--------|--------------|
| **WW1** | Port quest-engine into Seven | `todo` | None |
| **WW2** | Port memory-replay into Seven | `todo` | None |
| **WW3** | Port foreshadowing-mystery into Seven | `todo` | None |
| **WW4** | Port pillar-harvester (plus ripple-effect, preference-harvester) into Seven | `todo` | None |
| **WW5** | Port legend-reputation + divine-attunement into Seven | `todo` | None |
| **WW6** | Port emotional-arc into Seven | `todo` | None |
| **WW7** | Port relationship-browser into Seven | `todo` | None |
| **WW8** | Port story-import + scenario-forge into Seven | `todo` | None |
| **WW9** | WhimWeaver-in-Seven integration guide + end-to-end test | `todo` | WW1–WW8 must be done |

---

## 4. Seven Module Structure (Reference)

Each module folder: `src/modules/<id>/`

| File | Purpose |
|------|---------|
| `module.json` | Metadata (id, name, description, version, apiVersion, permission, toolPermissions) |
| `index.ts` | Tool definitions (exported via `factory: ModuleFactory`) |
| `prompt.md` | Module prompt instructions (auto-injected into system prompt) |
| `help.md` | Optional help text for users |
| `nexus.html` | Optional UI (if module needs custom UI, like Storyteller) |

**Template:** Copy `src/modules/storyteller/` (with UI) or `src/modules/dice/` (no UI).

**Weaver Care rules:**
- No raw user text persisted (store labels, ids, scores only)
- Tools blocked while `weaverCare.isPaused()` is true
- No network calls (local models only)
- No force-push/rebase/reset/stash; git only with `-C D:/AI/Seven-weaver`

---

## 5. Next Steps

1. **WW1** → Port `quest-engine.js` to `src/modules/quest/`
2. **WW2** → Port `memory-replay.js` to `src/modules/memory/`
3. **WW3** → Port `foreshadowing-mystery.js` to `src/modules/foreshadow/`
4. **WW4** → Port `pillar-harvester.js` (and related) to `src/modules/pillars/`
5. **WW5** → Port `legend-reputation.js` + `divine-attunement.js` to `src/modules/renown/`
6. **WW6** → Port `emotional-arc.js` to `src/modules/arc/`
7. **WW7** → Port `relationship-browser.js` to `src/modules/relations/`
8. **WW8** → Port `story-import.js` + `scenario-forge.js` to `src/modules/ww-import/`
9. **WW9** → Integration guide + e2e test script

**Verification:** After each port:
- `npm run test` (module tests pass)
- `npm run typecheck` (no type errors)
- `npm run build` (build succeeds)
- Push to `origin weaver-care`

---

**Last updated:** 2026-12-06  \
**Contact:** `/dev` (Hermes agent, default profile)  \
**Branch:** `weaver-care` (Seven-weaver)  \
**Fork:** `D:/AI/Seven-weaver` (from `Grim-/Seven`)

**Note:** `D:/AI/Seven-weaver` is a local development path. Deployment should use environment-based configuration.
