import type { ToolDef } from '../../engine/tools/types'
import { generateLocalRipplePreview, recordDecision, getDecisionCallbackInjection, analyzeMessageForDecisions, previewRippleEffects } from './consequences-impl.js'
import type { Decision, RippleEffect } from './consequences-types.js'

type Json = Record<string, unknown>

const base = { group: 'consequences', needsWorkspace: false, permission: 'none' as const }

const consequencesTools: ToolDef[] = [
  {
    ...base,
    name: 'consequences_record_decision',
    maxRepeats: 1,
    activity: () => 'recording a player decision',
    description: 'Record a player decision with full context for future ripple analysis. Call this after each significant player choice.',
    params: {
      type: 'object',
      properties: {
        context: {
          type: 'object',
          properties: {
            sceneId: { type: 'string', description: 'Scene identifier (e.g., "forest_encounter")' },
            scenarioId: { type: 'string', description: 'Scenario identifier (e.g., "quest_1")' },
            blocId: { type: 'string', description: 'Bloc/scene block identifier' }
          },
          required: []
        },
        choice: { type: 'string', description: 'What the player chose to do or say' },
        alternatives: {
          type: 'array',
          items: { type: 'string' },
          description: 'Other options that were available'
        },
        decisionType: {
          type: 'string',
          enum: ['binary', 'multiple', 'open', 'action', 'implicit'],
          description: 'Type of decision'
        }
      },
      required: ['choice']
    },
    execute: async (params: Json) => {
      const context = (params.context as Json) || {}
      const choice = String(params.choice ?? '')
      const alternatives = Array.isArray(params.alternatives) ? params.alternatives.map(String) : []
      const decisionType = (params.decisionType as string) || 'open'

      recordDecision(
        {
          sceneId: context.sceneId as string,
          scenarioId: context.scenarioId as string,
          blocId: context.blocId as string
        },
        choice,
        alternatives,
        decisionType as any
      )

      const preview = generateLocalRipplePreview(choice)
      let output = `Decision recorded: "${choice.substring(0, 80)}..."

Ripple effects:
`
      for (const ripple of preview) {
        output += `- [${ripple.scope}] ${ripple.description}
`
      }
      return output
    }
  },
  {
    ...base,
    name: 'consequences_get_decision_callbacks',
    maxRepeats: 1,
    activity: () => 'retrieving relevant decision callbacks',
    description: 'Get decision callbacks that are relevant to the current narrative context. Use this to inject past decisions into the prompt.',
    params: {
      type: 'object',
      properties: {
        scene_type: { type: 'string', description: 'Current scene type or identifier' },
        characters: {
          type: 'array',
          items: { type: 'string' },
          description: 'Characters present in current context'
        },
        themes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Current story themes'
        },
        keywords: {
          type: 'array',
          items: { type: 'string' },
          description: 'Current story keywords'
        }
      }
    },
    execute: async (params: Json) => {
      const context = {
        scene_type: params.scene_type as string,
        characters: Array.isArray(params.characters) ? params.characters.map(String) : [],
        themes: Array.isArray(params.themes) ? params.themes.map(String) : [],
        keywords: Array.isArray(params.keywords) ? params.keywords.map(String) : []
      }

      const callbacks = await getDecisionCallbackInjection(context)

      if (!callbacks.trim()) {
        return '[No relevant decision callbacks found for current context]'
      }

      return callbacks
    }
  },
  {
    ...base,
    name: 'consequences_preview_ripple',
    maxRepeats: 1,
    activity: () => 'previewing ripple effects of a choice',
    description: 'Preview the potential ripple effects of a potential choice before making it.',
    params: {
      type: 'object',
      properties: {
        choice: { type: 'string', description: 'The potential choice to analyze' },
        context: {
          type: 'object',
          properties: {
            scene_type: { type: 'string', description: 'Current scene type' },
            characters: { type: 'array', items: { type: 'string' } },
            themes: { type: 'array', items: { type: 'string' } },
            keywords: { type: 'array', items: { type: 'string' } }
          }
        }
      },
      required: ['choice']
    },
    execute: async (params: Json) => {
      const choice = String(params.choice)
      const context = (params.context as Json) || {}

      const rippleEffects = await previewRippleEffects(choice, {
        scene_type: context.scene_type as string,
        characters: Array.isArray(context.characters) ? context.characters.map(String) : [],
        themes: Array.isArray(context.themes) ? context.themes.map(String) : [],
        keywords: Array.isArray(context.keywords) ? context.keywords.map(String) : []
      })

      let output = `Ripple effects for: "${choice.substring(0, 80)}..."

`
      for (const effect of rippleEffects) {
        output += `- [${effect.scope}] ${effect.description}`
        if (effect.effect_type) output += ` (${effect.effect_type})`
        output += '
'
      }
      return output
    }
  }
]

export { consequencesTools }
