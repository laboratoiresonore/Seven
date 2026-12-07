import { ToolError, optStr, str, type ToolContext, type ToolDef } from '../../engine/tools/types'
import { gateTool, shouldRunCustomGate } from '../../engine/permissions/gate'

const MEMORY_TYPES = {
  pivotal: { label: 'Pivotal Moment', desc: 'A turning point in the story' },
  emotional: { label: 'Emotional Beat', desc: 'A deeply emotional moment' },
  revelation: { label: 'Revelation', desc: 'Important information revealed' },
  interaction: { label: 'Key Interaction', desc: 'Significant character interaction' },
  decision: { label: 'Decision Point', desc: 'A choice that shaped the story' },
  achievement: { label: 'Achievement', desc: 'A notable accomplishment' },
  discovery: { label: 'Discovery', desc: 'Something new was found' },
  conflict: { label: 'Conflict', desc: 'A moment of confrontation' }
}

const SIGNIFICANCE_LEVELS = {
  minor: { label: 'Minor', weight: 1 },
  notable: { label: 'Notable', weight: 2 },
  significant: { label: 'Significant', weight: 3 },
  major: { label: 'Major', weight: 5 },
  legendary: { label: 'Legendary', weight: 10 }
}

const PREFERENCE_CATEGORIES = {
  genres: { label: 'Genres', desc: 'Story genres' },
  themes: { label: 'Themes', desc: 'Recurring themes' },
  pacing: { label: 'Pacing', desc: 'Story pace' },
  tones: { label: 'Tones', desc: 'Emotional tones' },
  characters: { label: 'Characters', desc: 'Character types' },
  scenarios: { label: 'Scenarios', desc: 'Situation types' },
  interactions: { label: 'Interactions', desc: 'How you prefer to interact' }
}

const SIX_PILLARS = {
  WORSHIP: { label: 'Worship', desc: 'What do you admire, aspire to, or hold sacred?' },
  WOUNDS: { label: 'Wounds', desc: 'What hurts you? What are your deepest fears and traumas?' },
  INEVITABILITY: { label: 'Inevitability', desc: 'What do you believe is destined or fated?' },
  BEAUTY_TRIGGERS: { label: 'Beauty Triggers', desc: 'What moves you? What creates wonder or awe?' },
  SELF_MYTHS: { label: 'Self Myths', desc: 'What stories do you tell yourself about who you are?' },
  TRUTH_THRESHOLD: { label: 'Truth Threshold', desc: 'How much truth can you handle?' }
}

function getSanitizedSummary(text: string, maxLen: number = 200): string {
  return text.substring(0, maxLen) + (text.length > maxLen ? '...' : '')
}

// In-memory storage - labels/weights only, no raw user text
let storedMemories: { id: string; type: string; title: string; summary: string; timestamp: string; significance: string }[] = []
let learnedPreferences: Record<string, Record<string, number>> = {}
let harvestedPillars: Record<string, { id: string; content: string; timestamp: string; confidence: number }[]> = []

const memoryReplay: ToolDef = {
  name: 'memory_replay',
  group: 'memory',
  needsWorkspace: false,
  lookup: true,
  activity: () => 'recalling memories',
  description: 'Search and recall memories from the story archive by type, significance, or label. Returns memory labels and summaries - never raw user text.',
  params: {
    type: 'object',
    properties: {
      query: { type: ['string', 'null'], description: 'Search by label, type, or significance' },
      type: { type: ['string', 'null'], enum: ['pivotal', 'emotional', 'revelation', 'interaction', 'decision', 'achievement', 'discovery', 'conflict', null], description: 'Filter by memory type' },
      significance: { type: ['string', 'null'], enum: ['minor', 'notable', 'significant', 'major', 'legendary', null], description: 'Filter by significance level' },
      id: { type: ['string', 'null'], description: 'Read one memory by id' }
    }
  },
  async execute(params, ctx) {
    if (shouldRunCustomGate(ctx.permissions)) {
      await gateTool(ctx.permissions, { name: 'memory_replay', group: 'memory', permission: 'none' }, params)
    }

    const id = optStr(params, 'id')?.trim()
    if (id) {
      const memory = storedMemories.find(m => m.id === id)
      if (!memory) throw new ToolError('There is no memory ' + id)
      return memory.title + '\n\n' + getSanitizedSummary(memory.summary, 500)
    }

    const type = optStr(params, 'type')?.trim().toLowerCase()
    const significance = optStr(params, 'significance')?.trim().toLowerCase()
    const query = optStr(params, 'query')?.trim().toLowerCase()

    let result = [...storedMemories]

    if (type && type !== 'all') {
      result = result.filter(m => m.type === type)
    }
    if (significance) {
      result = result.filter(m => m.significance === significance)
    }
    if (query) {
      result = result.filter(m =>
        m.title.toLowerCase().includes(query) ||
        m.summary.toLowerCase().includes(query) ||
        m.type.toLowerCase().includes(query)
      )
    }

    if (!result.length) {
      return { text: 'No memories match. Try a broader query.', empty: true }
    }

    const types = Object.keys(MEMORY_TYPES)
    const sigs = Object.keys(SIGNIFICANCE_LEVELS)

    const output: string[] = []
    output.push('Found ' + result.length + ' memory' + (result.length === 1 ? '' : 'ies'))
    output.push('Available types: ' + types.join(', '))
    output.push('Significance levels: ' + sigs.join(', '))
    output.push('')

    const shown = result.slice(0, 15).map(m =>
      '- ' + m.id + ' (' + m.type + ', ' + m.significance + '): ' + getSanitizedSummary(m.title, 60)
    )
    output.push(shown.join('\n'))

    if (result.length > 15) {
      output.push('\n...and ' + (result.length - 15) + ' more. Add filters to narrow.')
    }

    return output.join('\n')
  }
}

const preferenceHarvest: ToolDef = {
  name: 'preference_harvest',
  group: 'memory',
  needsWorkspace: false,
  lookup: true,
  activity: () => 'harvesting preferences',
  description: 'Search learned preferences for categories. Returns preference labels and weights - never raw user text.',
  params: {
    type: 'object',
    properties: {
      category: { type: ['string', 'null'], enum: ['genres', 'themes', 'pacing', 'tones', 'characters', 'scenarios', 'interactions', null], description: 'Filter by category' },
      limit: { type: ['number', 'null'], description: 'Max preferences to return (default 5)' }
    }
  },
  async execute(params, ctx) {
    if (shouldRunCustomGate(ctx.permissions)) {
      await gateTool(ctx.permissions, { name: 'preference_harvest', group: 'memory', permission: 'none' }, params)
    }

    const category = optStr(params, 'category')?.trim().toLowerCase()
    const limit = Math.min(parseInt(str(params, 'limit') || '5'), 20) || 5

    if (category && !(category in PREFERENCE_CATEGORIES)) {
      throw new ToolError('Invalid category: ' + category)
    }

    const cats = category ? [category] : Object.keys(PREFERENCE_CATEGORIES)
    const output: string[] = []

    output.push('Preference Categories:')
    output.push(Object.entries(PREFERENCE_CATEGORIES).map(([k, v]) => '- ' + k + ': ' + v.label).join('\n'))
    output.push('')

    for (const cat of cats) {
      const prefs = learnedPreferences[cat] || {}
      const top = Object.entries(prefs)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([value, score]) => '  ' + value + ': ' + score)
        .join('\n')

      if (top) {
        output.push(cat + ': ' + PREFERENCE_CATEGORIES[cat].label)
        output.push(top)
        output.push('')
      }
    }

    return output.length > 1 ? output.join('\n') : 'No preference data harvested yet.'
  }
}

const pillarHarvest: ToolDef = {
  name: 'pillar_harvest',
  group: 'memory',
  needsWorkspace: false,
  lookup: true,
  activity: () => 'harvesting pillars',
  description: 'Search harvested psychological pillars. Returns pillar labels and confidence - never raw user text.',
  params: {
    type: 'object',
    properties: {
      pillar: { type: ['string', 'null'], enum: ['WORSHIP', 'WOUNDS', 'INEVITABILITY', 'BEAUTY_TRIGGERS', 'SELF_MYTHS', 'TRUTH_THRESHOLD', null], description: 'Filter by pillar' },
      minConfidence: { type: ['number', 'null'], description: 'Minimum confidence threshold (0-1)' }
    }
  },
  async execute(params, ctx) {
    if (shouldRunCustomGate(ctx.permissions)) {
      await gateTool(ctx.permissions, { name: 'pillar_harvest', group: 'memory', permission: 'none' }, params)
    }

    const pillar = optStr(params, 'pillar')?.trim().toUpperCase()
    const minConf = parseFloat(str(params, 'minConfidence') || '0') || 0

    const pillars = pillar ? [pillar] : Object.keys(SIX_PILLARS)
    const output: string[] = []

    output.push('Six Pillars Profile:')
    output.push(Object.entries(SIX_PILLARS).map(([k, v]) => '- ' + k + ': ' + v.label).join('\n'))
    output.push('')

    for (const p of pillars) {
      const revelations = harvestedPillars[p] || []
        .filter(r => r.confidence >= minConf)
        .slice(0, 10)

      if (revelations.length) {
        output.push(p + ': ' + SIX_PILLARS[p].label)
        output.push(revelations.map(r => '  [' + Math.round(r.confidence * 100) + '%] ' + getSanitizedSummary(r.content, 100)).join('\n'))
        output.push('')
      }
    }

    return output.length > 1 ? output.join('\n') : 'No pillar data harvested yet.'
  }
}

const profileReveal: ToolDef = {
  name: 'profile_reveal',
  group: 'memory',
  needsWorkspace: false,
  activity: () => 'revealing profile',
  description: 'Get a summary of your psychological profile. Returns sanitized labels and weights - never raw user text.',
  params: {
    type: 'object',
    properties: {
      section: { type: ['string', 'null'], enum: ['preferences', 'pillars', 'all', null], description: 'Which section to show' }
    }
  },
  async execute(params, ctx) {
    if (shouldRunCustomGate(ctx.permissions)) {
      await gateTool(ctx.permissions, { name: 'profile_reveal', group: 'memory', permission: 'custom' }, params)
    }

    const section = optStr(params, 'section')?.trim().toLowerCase()
    const output: string[] = []

    if (section !== 'pillars') {
      output.push('=== LEARNED PREFERENCES ===')
      output.push(Object.entries(PREFERENCE_CATEGORIES).map(([k, v]) => {
        const prefs = learnedPreferences[k] || {}
        const top = Object.entries(prefs).sort((a, b) => b[1] - a[1]).slice(0, 3)
        return v.label + ': ' + (top.length ? top.map(([val, score]) => val + ' (' + score + ')').join(', ') : 'none yet')
      }).join('\n'))
      output.push('')
    }

    if (section !== 'preferences') {
      output.push('=== HARVESTED PILLARS ===')
      output.push(Object.entries(SIX_PILLARS).map(([k, v]) => {
        const revelations = harvestedPillars[k] || []
        return v.label + ': ' + revelations.length + ' insights'
      }).join('\n'))
    }

    return output.join('\n')
  }
}

export const MEMORY_TOOLS: ToolDef[] = [memoryReplay, preferenceHarvest, pillarHarvest, profileReveal]
