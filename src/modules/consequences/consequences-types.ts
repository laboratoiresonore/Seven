export type Decision = {
  decision_id: string
  timestamp: string
  scenario_id: string
  scene_id: string
  block_id: string
  decision_type: 'binary' | 'multiple' | 'open' | 'action' | 'implicit'
  choice_made: string
  alternatives: string[]
  narrative_context: string
  ripple_effects: RippleEffect[]
  callbacks: DecisionCallback[]
}

export type RippleEffect = {
  scope: 'immediate' | 'short' | 'medium' | 'long'
  description: string
  effect_type?: 'narrative' | 'character' | 'faction' | 'place'
  affected_entity?: string
  certainty?: number
}

export type DecisionCallback = {
  decision_id: string
  choice_made: string
  context_hint: string
  relevance: number
  used?: boolean
}

export type DecisionPatterns = {
  risk_taking: number // -1 to 1
  social_preference: number // -1 to 1
  emotional_openness: number // -1 to 1
  action_vs_words: number // -1 to 1
  authority_stance: number // -1 to 1
  sacrifice_willingness: number // -1 to 1
}
