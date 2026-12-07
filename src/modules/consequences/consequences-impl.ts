/**
 * Consequences module - port of WhimWeaver's decision-propagation + ripple-effect
 * Records player decisions as structured facts, propagates ripple effects,
 * and surfaces due consequences to the narrator
 */

import type { Decision, RippleEffect, DecisionCallback, DecisionPatterns } from './consequences-types.js'

// ============================================================================
// State
// ============================================================================

const MAX_DECISIONS = 50

// Decisions for current session
let sessionDecisions: Decision[] = []

// Pending ripple effects (will be resolved based on context)
let pendingRipples: RippleEffect[] = []

// Decision pattern analysis
let decisionPatterns: DecisionPatterns = {
  risk_taking: 0.0,
  social_preference: 0.0,
  emotional_openness: 0.0,
  action_vs_words: 0.0,
  authority_stance: 0.0,
  sacrifice_willingness: 0.0
}

// ============================================================================
// Core Functions
// ============================================================================

/**
 * Record a decision made by the user
 * @param context - Narrative context (sceneId, scenarioId, blocId)
 * @param choice - The choice made
 * @param alternatives - Other options available
 * @param decisionType - Type: binary, multiple, open, action, implicit
 * @returns The recorded decision
 */
export function recordDecision(
  context: { sceneId?: string; scenarioId?: string; blocId?: string },
  choice: string,
  alternatives: string[] = [],
  decisionType: 'binary' | 'multiple' | 'open' | 'action' | 'implicit' = 'open'
): Decision {
  // Deduplicate: skip if a decision with the same choice text exists in the same scene
  const isDuplicate = sessionDecisions.some(d => {
    if (d.choice_made === choice && d.scene_id === (context.sceneId || 'unknown')) {
      return true
    }
    if (d.block_id === (context.blocId || 'unknown') &&
        d.choice_made.trim().toLowerCase() === choice.trim().toLowerCase()) {
      return true
    }
    return false
  })

  if (isDuplicate) {
    console.log('[Consequences] Duplicate decision skipped:', choice.substring(0, 60))
    return sessionDecisions.find(d => d.choice_made.trim().toLowerCase() === choice.trim().toLowerCase())!
  }

  const decision: Decision = {
    decision_id: \`dec_\${Date.now()}_\${Math.random().toString(36).substring(2, 11)}\`,
    timestamp: new Date().toISOString(),
    scenario_id: context.scenarioId || 'unknown',
    scene_id: context.sceneId || 'unknown',
    block_id: context.blocId || 'unknown',
    decision_type: decisionType,
    choice_made: choice,
    alternatives: alternatives,
    narrative_context: context.substring(0, 500),
    ripple_effects: [],
    callbacks: []
  }

  sessionDecisions.push(decision)
  updateDecisionPatterns(decision)
  capDecisions()

  return decision
}

/**
 * Get pending callbacks for current context
 */
export function getDecisionCallbacks(
  context: {
    scene_type?: string
    characters?: string[]
    themes?: string[]
    keywords?: string[]
  }
): DecisionCallback[] {
  return findLocalCallbacks(context)
}

/**
 * Get all session decisions
 */
export function getSessionDecisions(): Decision[] {
  return sessionDecisions
}

/**
 * Get decision patterns
 */
export function getDecisionPatterns(): DecisionPatterns {
  return { ...decisionPatterns }
}

/**
 * Clear session decisions
 */
export function clearSessionDecisions(): void {
  sessionDecisions = []
  pendingRipples = []
}

// ============================================================================
// Internal Functions
// ============================================================================

function capDecisions(): void {
  if (sessionDecisions.length > MAX_DECISIONS) {
    sessionDecisions = sessionDecisions.slice(-MAX_DECISIONS)
  }
}

function findLocalCallbacks(
  context: {
    scene_type?: string
    characters?: string[]
    themes?: string[]
    keywords?: string[]
  }
): DecisionCallback[] {
  const callbacks: DecisionCallback[] = []
  const contextCharacters = new Set((context.characters || []).map(c => c.toLowerCase()))
  const contextThemes = new Set((context.themes || []).map(t => t.toLowerCase()))
  const contextKeywords = new Set((context.keywords || []).map(k => k.toLowerCase()))

  for (const decision of sessionDecisions) {
    let relevance = 0

    if (context.scene_type && decision.scene_id === context.scene_type) {
      relevance += 0.4
    } else if (context.scene_type && decision.scenario_id === context.scene_type) {
      relevance += 0.2
    }

    const unusedCallbacks = (decision.callbacks || []).filter(c => !c.used)
    if (unusedCallbacks.length > 0) {
      relevance += 0.3
    }

    const decisionText = (decision.narrative_context + ' ' + decision.choice_made).toLowerCase()
    for (const char of contextCharacters) {
      if (decisionText.includes(char)) relevance += 0.15
    }
    for (const theme of contextThemes) {
      if (decisionText.includes(theme)) relevance += 0.1
    }
    for (const kw of contextKeywords) {
      if (decisionText.includes(kw)) relevance += 0.05
    }

    if (relevance >= 0.2) {
      callbacks.push({
        decision_id: decision.decision_id,
        choice_made: decision.choice_made,
        context_hint: \`Earlier, you \${decision.choice_made.substring(0, 100)}...\`,
        relevance: Math.min(relevance, 1.0)
      })
    }
  }
  return callbacks.sort((a, b) => b.relevance - a.relevance).slice(0, 3)
}

function updateDecisionPatterns(decision: Decision): void {
  const choiceText = decision.choice_made.toLowerCase()

  if (/risk|danger|bold|dare|challenge|confront/i.test(choiceText)) {
    decisionPatterns.risk_taking = Math.min(1.0, decisionPatterns.risk_taking + 0.1)
  } else if (/safe|careful|cautious|avoid|retreat/i.test(choiceText)) {
    decisionPatterns.risk_taking = Math.max(-1.0, decisionPatterns.risk_taking - 0.1)
  }

  if (/help|together|friend|ally|trust|share/i.test(choiceText)) {
    decisionPatterns.social_preference = Math.min(1.0, decisionPatterns.social_preference + 0.1)
  } else if (/alone|solo|myself|distrust|secret/i.test(choiceText)) {
    decisionPatterns.social_preference = Math.max(-1.0, decisionPatterns.social_preference - 0.1)
  }

  if (/feel|emotion|love|fear|admit|confess|vulnerable/i.test(choiceText)) {
    decisionPatterns.emotional_openness = Math.min(1.0, decisionPatterns.emotional_openness + 0.1)
  } else if (/hide|mask|stoic|suppress|ignore.*feeling/i.test(choiceText)) {
    decisionPatterns.emotional_openness = Math.max(-1.0, decisionPatterns.emotional_openness - 0.1)
  }

  if (/do|act|attack|grab|run|fight|move/i.test(choiceText)) {
    decisionPatterns.action_vs_words = Math.min(1.0, decisionPatterns.action_vs_words + 0.1)
  } else if (/say|tell|ask|speak|explain|convince/i.test(choiceText)) {
    decisionPatterns.action_vs_words = Math.max(-1.0, decisionPatterns.action_vs_words - 0.1)
  }
}

export function generateLocalRipplePreview(choice: string): RippleEffect[] {
  const preview: RippleEffect[] = []
  const choiceText = choice.toLowerCase()

  if (/risk|danger|bold/i.test(choiceText)) {
    preview.push({ scope: 'immediate', description: 'NPCs may react with surprise or concern' })
    preview.push({ scope: 'short', description: 'Your reputation for boldness increases' })
  }

  if (/help|trust|ally/i.test(choiceText)) {
    preview.push({ scope: 'immediate', description: 'The character becomes more favorable toward you' })
    preview.push({ scope: 'medium', description: 'May unlock alliance opportunities later' })
  }

  if (/betray|deceive|lie/i.test(choiceText)) {
    preview.push({ scope: 'short', description: 'Trust levels with affected characters decrease' })
    preview.push({ scope: 'long', description: 'May create future consequences or revenge plots' })
  }

  if (/fight|attack|confront/i.test(choiceText)) {
    preview.push({ scope: 'immediate', description: 'Combat or confrontation begins' })
    preview.push({ scope: 'short', description: 'Character relationships may be damaged' })
  }

  if (/flee|escape|retreat/i.test(choiceText)) {
    preview.push({ scope: 'immediate', description: 'Immediate danger is avoided' })
    preview.push({ scope: 'medium', description: 'The threat may resurface later' })
  }

  if (preview.length === 0) {
    preview.push({ scope: 'immediate', description: 'The story continues to unfold based on your choice', effect_type: 'narrative' })
  }

  return preview
}

export function analyzeMessageForDecisions(message: string, context: { sceneId?: string; scenarioId?: string; blocId?: string }): void {
  const patterns = [
    { pattern: /\*([^*]+)\*/, type: 'action' as const },
    { pattern: /I (choose|pick|select|decide|go with|opt for) (.+?)(?:\.|$)/i, type: 'binary' as const },
    { pattern: /\"([^"]+)\"/, type: 'open' as const },
    { pattern: /I (attack|flee|help|ignore|trust|betray|accept|refuse|agree|disagree|follow|stay)/i, type: 'action' as const }
  ]

  for (const { pattern, type } of patterns) {
    const match = message.match(pattern)
    if (match) {
      const choice = match[1] || match[2] || match[0]
      recordDecision(context, choice, [], type)
      break
    }
  }
}

export async function getDecisionCallbackInjection(
  context: {
    scene_type?: string
    characters?: string[]
    themes?: string[]
    keywords?: string[]
  }
): Promise<string> {
  const callbacks = getDecisionCallbacks(context)
  if (callbacks.length === 0) return ''

  let injection = '\n[STORY CONTINUITY - Past player decisions to potentially reference:\n'
  for (const callback of callbacks.slice(0, 3)) {
    injection += `- \${callback.context_hint}\n`
  }
  injection += 'Naturally weave these into the narrative when appropriate.]\n'

  return injection
}

export async function previewRippleEffects(
  choice: string,
  context: {
    scene_type?: string
    characters?: string[]
    themes?: string[]
    keywords?: string[]
  }
): Promise<RippleEffect[]> {
  return generateLocalRipplePreview(choice)
}
