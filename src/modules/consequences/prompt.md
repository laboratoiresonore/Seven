# Consequences Module

The consequences module ports WhimWeaver's decision-propagation and ripple-effect logic to Seven's TypeScript module system.

## Purpose

- Record player decisions as structured facts
- Propagate ripple effects based on those decisions
- Surface due consequences to the narrator
- Analyze decision patterns for continuity

## Files

- `consequences-impl.ts` - Core implementation (decision storage, pattern analysis, ripple preview)
- `consequences-types.ts` - TypeScript type definitions
- `index.ts` - Module entry point
- `tools.ts` - Tool definitions for Seven's tool system
- `kind.ts` - Module kind registration
- `module.json` - Module metadata

## Tools

### `consequences_record_decision`

Records a player decision with full context.

**Parameters:**
- `context.sceneId` - Scene identifier
- `context.scenarioId` - Scenario identifier
- `context.blocId` - Bloc/scene block identifier
- `choice` - What the player chose to do or say
- `alternatives` - Other options available (optional)
- `decisionType` - Type: 'binary', 'multiple', 'open', 'action', 'implicit' (default: 'open')

### `consequences_get_decision_callbacks`

Retrieves decision callbacks relevant to current narrative context.

**Parameters:**
- `scene_type` - Current scene type or identifier
- `characters` - Characters present (optional)
- `themes` - Current story themes (optional)
- `keywords` - Current story keywords (optional)

### `consequences_preview_ripple`

Previews the ripple effects of a potential choice.

**Parameters:**
- `choice` - The potential choice to analyze
- `context.scene_type` - Current scene type
- `context.characters` - Characters present (optional)
- `context.themes` - Story themes (optional)
- `context.keywords` - Story keywords (optional)

## Decision Patterns

The module tracks six decision pattern dimensions:

1. `risk_taking` - From -1 (cautious) to 1 (risky)
2. `social_preference` - From -1 (solitary) to 1 (social)
3. `emotional_openness` - From -1 (reserved) to 1 (expressive)
4. `action_vs_words` - From -1 (verbal) to 1 (action-oriented)
5. `authority_stance` - From -1 (rebellious) to 1 (respectful)
6. `sacrifice_willingness` - From -1 (selfish) to 1 (altruistic)

## Ripple Effect Scopes

- `immediate` - Affects the current scene
- `short` - Affects next scene or two
- `medium` - Affects multiple scenes ahead
- `long` - Affects story long-term

## Integration

The module is registered as a Seven module with kind `consequences` and exposes three tools that can be used by the engine and agent.
