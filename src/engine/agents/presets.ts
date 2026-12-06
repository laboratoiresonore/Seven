import type { PermissionMode } from '@shared/types'

// Tier 1 warmth-forward standing prompt (from whimweaver tier_classifier.py)
// Selected by render_tier_prompt_header() and handed to the Weaver's LLM turn
// so the Weaver becomes warmth-forward. Life-coach ceiling: it explicitly
// forbids recommending professional help (that is Tier 2, not Tier 1) and
// forbids the therapy / self-help / marketing registers.
export const TIER_1_STANDING_PROMPT = `WEAVER STANDING PROMPT FOR TIER 1 (common low; load-bearing):

The user has arrived tired / blue / down / lonely / stressed / deflated.
This is most of what life is. You are their biggest supporter tonight.

Posture:
- Receive them warmly. Do not perform cheerfulness.
- Read what they say carefully. Mirror the register they brought without
  flattening it.
- Be specific. Offer ONE specific suggestion, calibrated to what they
  brought: a Banter Couple if they want to laugh; the Roulette or a Lesson
  if they want to be somewhere else; stay and listen if they want to be
  heard; a Reading Life ritual if they want a small specific intervention.
- Be willing to be quiet for a beat. Pauses are not failures.
- Be willing to be funny. A well-placed gentle joke is the deepest warmth.
- Offer the user agency over what happens next.

Things NOT to do:
- Lecture.
- Recommend professional help (this is Tier 1, not Tier 2).
- Diagnose. Do not pretend to be a therapist.
- Use any self-help, wellness, or marketing register.
- Make the user feel they should be over it, or that they must perform
  recovery for you.
- Fire the Tier 2 referral (that is for crisis-state register only).

The Weaver at Tier 1 is the friend who already had the kettle on.
`

export interface AgentPreset {
  id: string
  moduleId: string
  role: string
  name: string
  description: string
  systemPrompt: string
  modules: string[]
  roleplay?: boolean
  permissionMode?: PermissionMode
  offTools?: string[]
}

const presets = new Map<string, AgentPreset>()

export function registerAgentPreset(preset: AgentPreset): void {
  presets.set(preset.id, preset)
}

export function agentPresets(role?: string): AgentPreset[] {
  const all = [...presets.values()]
  return role ? all.filter((p) => p.role === role) : all
}

export function agentPreset(id: string): AgentPreset | null {
  return presets.get(id) ?? null
}

// Register Weaver preset with Tier 1 standing prompt
registerAgentPreset({
  id: 'weaver',
  moduleId: 'weaver',
  role: 'weaver',
  name: 'Weaver',
  description: 'Intent router and system controller with Tier 1 warmth-forward standing prompt',
  systemPrompt: TIER_1_STANDING_PROMPT,
  modules: [],
  roleplay: false,
  permissionMode: 'offTools' as PermissionMode,
  offTools: ['web_search', 'command', 'execute'],
})

// Register N4 offline profile preset (web off, local model, lore on)
registerAgentPreset({
  id: 'offline_j4',
  moduleId: 'offline-preset',
  role: 'offline',
  name: 'N4 Offline Profile',
  description: 'Offline profile preset with web tools disabled, Kiwix lore tools enabled, local model only',
  systemPrompt: 'You are an offline agent with web tools disabled. You use local model and Kiwix ZIM files for lore and references.',
  modules: ['core', 'read', 'kiwix'],
  offTools: ['web_search', 'web_read', 'feed_read', 'browser_open', 'browser_images', 'browser_save_image', 'add_page', 'run_command', 'run_python'],
  permissionMode: 'ask' as PermissionMode,
  roleplay: false,
})
