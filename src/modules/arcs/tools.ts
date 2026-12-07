import { ToolError, optStr, type ToolDef } from '../../engine/tools/types'
import { cleanRelationships, upsertRelationship, searchRelationships, type RelationshipEntry } from '@shared/relationships'
import { writeJson } from '../../engine/util/fs'
import { dataRoot } from '../../engine/util/paths'
import fs from 'node:fs'
import path from 'node:path'

// ============================================================================
// Types & Interfaces
// ============================================================================

export interface EmotionalState {
  tension: number // 0-1
  valence: number // -1 to 1
  arousal: number // 0-1
  dominantEmotion: string
}

export interface ArcPhase {
  label: string
  position: number // 0-1 fraction of story
  description: string
}

export const ARC_PHASES = {
  exposition: { label: 'Exposition', position: 0.1, description: 'Setting the stage' },
  rising_action: { label: 'Rising Action', position: 0.3, description: 'Conflict develops' },
  climax: { label: 'Climax', position: 0.6, description: 'Peak tension' },
  falling_action: { label: 'Falling Action', position: 0.8, description: 'Resolution begins' },
  resolution: { label: 'Resolution', position: 0.95, description: 'Story concludes' },
} as const

export type ArcPhaseKey = keyof typeof ARC_PHASES

export interface StoryArc {
  phase: ArcPhaseKey
  progressPercent: number
  beats: StoryBeat[]
}

export interface StoryBeat {
  id: string
  timestamp: string
  tension?: number
  valence?: number
  arousal?: number
  dominantEmotion?: string
  notes?: string
  relatedCharacters?: string[] // relationship IDs
}

export interface ArcData {
  currentEmotionalState: EmotionalState
  storyArc: StoryArc
  emotionalTimeline: EmotionalState[]
}

// ============================================================================
// Helper functions
// ============================================================================

function getTensionLevel(tension: number): { label: string; intensity: string } {
  if (tension < 0.2) return { label: 'Low', intensity: 'calm' }
  if (tension < 0.4) return { label: 'Moderate', intensity: 'relaxed' }
  if (tension < 0.6) return { label: 'Medium', intensity: 'intrigued' }
  if (tension < 0.8) return { label: 'High', intensity: 'tense' }
  return { label: 'Extreme', intensity: 'intense' }
}

// ============================================================================
// File paths
// ============================================================================

const ARCS_DATA_DIR = path.join(dataRoot, 'arcs')
const STORAGE_FILE = path.join(ARCS_DATA_DIR, 'storage.json')
const RELATIONSHIPS_FILE = path.join(ARCS_DATA_DIR, 'relationships.json')

// ============================================================================
// Storage helpers
// ============================================================================

function ensureDataDir(): void {
  if (!fs.existsSync(ARCS_DATA_DIR)) {
    fs.mkdirSync(ARCS_DATA_DIR, { recursive: true })
  }
}

function readArcData(): ArcData {
  ensureDataDir()
  try {
    const raw = fs.readFileSync(STORAGE_FILE, 'utf-8')
    const data = JSON.parse(raw) as ArcData
    // Ensure timeline is always an array
    if (!Array.isArray(data.emotionalTimeline)) {
      data.emotionalTimeline = []
    }
    // Ensure beats is always an array
    if (!Array.isArray(data.storyArc.beats)) {
      data.storyArc.beats = []
    }
    return data
  } catch {
    return {
      currentEmotionalState: {
        tension: 0.5,
        valence: 0,
        arousal: 0.5,
        dominantEmotion: 'neutral',
      },
      storyArc: {
        phase: 'exposition',
        progressPercent: 0,
        beats: [],
      },
      emotionalTimeline: [],
    }
  }
}

function writeArcData(data: ArcData): void {
  ensureDataDir()
  // Cap timeline to 100 entries, beats to 50
  if (data.emotionalTimeline.length > 100) {
    data.emotionalTimeline = data.emotionalTimeline.slice(-100)
  }
  if (data.storyArc.beats.length > 50) {
    data.storyArc.beats = data.storyArc.beats.slice(-50)
  }
  writeJson(STORAGE_FILE, data)
}

function readRelationships(): RelationshipEntry[] {
  ensureDataDir()
  try {
    const raw = fs.readFileSync(RELATIONSHIPS_FILE, 'utf-8')
    return cleanRelationships(JSON.parse(raw))
  } catch {
    return []
  }
}

function writeRelationships(list: RelationshipEntry[]): void {
  ensureDataDir()
  writeJson(RELATIONSHIPS_FILE, list)
}

// ============================================================================
// Module tools
// ============================================================================

const getArcState: ToolDef = {
  name: 'arcs_get_state',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'retrieving emotional arc state',
  intent: 'Get current emotional arc state (tension, valence, arousal, dominant emotion, arc phase)',
  params: {
    type: 'object',
    properties: {},
  },
  async execute(_args) {
    const data = readArcData()
    const tensionLevel = getTensionLevel(data.currentEmotionalState.tension)
    const phase = ARC_PHASES[data.storyArc.phase]

    return JSON.stringify(
      {
        tension: data.currentEmotionalState.tension,
        tensionLevel: tensionLevel.label,
        valence: data.currentEmotionalState.valence,
        arousal: data.currentEmotionalState.arousal,
        dominantEmotion: data.currentEmotionalState.dominantEmotion,
        phase: phase.label,
        phaseDescription: phase.description,
        progressPercent: data.storyArc.progressPercent,
        timelineLength: data.emotionalTimeline.length,
        beatsCount: data.storyArc.beats.length,
      },
      null,
      2
    )
  },
}

const updateTension: ToolDef = {
  name: 'arcs_update_tension',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'updating story tension',
  intent: 'Adjust story tension level (0-1) and record a beat',
  params: {
    type: 'object',
    properties: {
      delta: {
        type: 'number',
        description: 'Change in tension (-1 to 1, positive = increase)',
        minimum: -1,
        maximum: 1,
      },
      reason: {
        type: 'string',
        description: 'Reason for tension change (e.g., "character confronts antagonist")',
      },
      notes: {
        type: 'string',
        description: 'Additional notes about this beat',
      },
    },
    required: ['delta'],
  },
  async execute(args) {
    const data = readArcData()
    const delta = Number(args.delta)
    const notes = optStr(args, 'notes') ?? ''

    // Update tension (clamped to 0-1)
    data.currentEmotionalState.tension = Math.max(0, Math.min(1, data.currentEmotionalState.tension + delta))

    // Record beat
    const beat: StoryBeat = {
      id: `beat_${Date.now()}`,
      timestamp: new Date().toISOString(),
      tension: data.currentEmotionalState.tension,
      valence: data.currentEmotionalState.valence,
      arousal: data.currentEmotionalState.arousal,
      dominantEmotion: data.currentEmotionalState.dominantEmotion,
      notes,
    }
    data.storyArc.beats.push(beat)

    // Update timeline
    data.emotionalTimeline.push({ ...data.currentEmotionalState })

    writeArcData(data)

    const tensionLevel = getTensionLevel(data.currentEmotionalState.tension)

    return JSON.stringify(
      {
        success: true,
        newTension: data.currentEmotionalState.tension,
        tensionLevel: tensionLevel.label,
        phase: data.storyArc.phase,
        beatId: beat.id,
        notes: beat.notes,
      },
      null,
      2
    )
  },
}

const setArcPhase: ToolDef = {
  name: 'arcs_set_phase',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'setting story arc phase',
  intent: 'Update the current story arc phase (exposition, rising_action, climax, falling_action, resolution)',
  params: {
    type: 'object',
    properties: {
      phase: {
        type: 'string',
        description: `Phase key: ${Object.keys(ARC_PHASES).join(', ')}`,
        enum: Object.keys(ARC_PHASES),
      },
    },
    required: ['phase'],
  },
  async execute(args) {
    const phaseKey = args.phase as ArcPhaseKey
    const data = readArcData()

    data.storyArc.phase = phaseKey
    data.storyArc.progressPercent = ARC_PHASES[phaseKey].position * 100

    writeArcData(data)

    const phaseInfo = ARC_PHASES[phaseKey]
    return JSON.stringify(
      {
        success: true,
        phase: phaseKey,
        label: phaseInfo.label,
        description: phaseInfo.description,
        progressPercent: data.storyArc.progressPercent,
      },
      null,
      2
    )
  },
}

const updateEmotionalState: ToolDef = {
  name: 'arcs_update_emotion',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'updating emotional state',
  intent: 'Update dominant emotion and related emotional metrics',
  params: {
    type: 'object',
    properties: {
      dominantEmotion: {
        type: 'string',
        description: 'Dominant emotion (joy, sadness, anger, fear, surprise, disgust, anticipation, trust, neutral)',
      },
      tension: {
        type: 'number',
        description: 'Tension level (0-1)',
        minimum: 0,
        maximum: 1,
      },
      valence: {
        type: 'number',
        description: 'Valence (-1 to 1, negative = negative emotion)',
        minimum: -1,
        maximum: 1,
      },
      arousal: {
        type: 'number',
        description: 'Arousal level (0-1, 0 = calm, 1 = excited)',
        minimum: 0,
        maximum: 1,
      },
    },
  },
  async execute(args) {
    const data = readArcData()

    if (args.dominantEmotion) {
      data.currentEmotionalState.dominantEmotion = String(args.dominantEmotion)
    }
    if (args.tension !== undefined) {
      data.currentEmotionalState.tension = Number(args.tension)
    }
    if (args.valence !== undefined) {
      data.currentEmotionalState.valence = Number(args.valence)
    }
    if (args.arousal !== undefined) {
      data.currentEmotionalState.arousal = Number(args.arousal)
    }

    // Record beat
    const beat: StoryBeat = {
      id: `beat_${Date.now()}`,
      timestamp: new Date().toISOString(),
      ...data.currentEmotionalState,
    }
    data.storyArc.beats.push(beat)
    data.emotionalTimeline.push({ ...data.currentEmotionalState })

    writeArcData(data)

    return JSON.stringify(
      {
        success: true,
        state: data.currentEmotionalState,
        phase: data.storyArc.phase,
      },
      null,
      2
    )
  },
}

const addCharacterRelationship: ToolDef = {
  name: 'arcs_add_relationship',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'adding character relationship',
  intent: 'Add or update a relationship entry for a character in the emotional arc',
  params: {
    type: 'object',
    properties: {
      target: {
        type: 'string',
        description: 'Target character name or @sheet:character_id',
      },
      category: {
        type: 'string',
        description: 'Category (person, place, thing, faction, concept, event)',
        enum: ['person', 'place', 'thing', 'faction', 'concept', 'event'],
      },
      role: {
        type: 'string',
        description: 'Character role in the story',
      },
      stance: {
        type: 'string',
        description: 'Stance (devoted, allied, friendly, neutral, wary, unfriendly, hostile)',
        enum: ['devoted', 'allied', 'friendly', 'neutral', 'wary', 'unfriendly', 'hostile'],
      },
      affinity: {
        type: 'number',
        description: 'Affinity score (-100 to 100)',
        minimum: -100,
        maximum: 100,
      },
      notes: {
        type: 'string',
        description: 'Relationship notes',
      },
    },
    required: ['target'],
  },
  async execute(args) {
    const list = readRelationships()
    const patch: Partial<RelationshipEntry> = {
      target: String(args.target),
      category: args.category as any,
      role: optStr(args, 'role') ?? '',
      stance: args.stance as any,
      notes: optStr(args, 'notes') ?? '',
    }
    if (args.affinity !== undefined) {
      patch.affinity = Number(args.affinity)
    }

    const result = upsertRelationship(list, patch)
    if (!result.ok) {
      throw new ToolError(`Multiple matches found. Please include more specific identifiers. Matches: ${result.matches.map((m) => m.id).join(', ')}`)
    }

    writeRelationships(result.list)
    const meta = {
      category: result.entry.category,
      stance: result.entry.stance,
      affinity: result.entry.affinity ?? 0,
    }

    return JSON.stringify(
      {
        success: true,
        id: result.entry.id,
        target: result.entry.target,
        created: result.created,
        meta,
      },
      null,
      2
    )
  },
}

const searchRelationshipsTool: ToolDef = {
  name: 'arcs_search_relationships',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'searching relationships',
  intent: 'Search relationships by query string with optional filters',
  params: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search query (name, role, notes)',
      },
      category: {
        type: 'string',
        description: 'Filter by category',
        enum: ['person', 'place', 'thing', 'faction', 'concept', 'event'],
      },
      stance: {
        type: 'string',
        description: 'Filter by stance',
        enum: ['devoted', 'allied', 'friendly', 'neutral', 'wary', 'unfriendly', 'hostile'],
      },
    },
  },
  async execute(args) {
    const list = readRelationships()
    const results = searchRelationships(list, optStr(args, 'query') ?? '', {
      category: args.category as any,
      stance: args.stance as any,
    })

    return JSON.stringify(
      results.map((r) => ({
        id: r.entry.id,
        target: r.entry.target,
        category: r.entry.category,
        role: r.entry.role,
        stance: r.entry.stance,
        affinity: r.entry.affinity ?? 0,
        notes: r.entry.notes,
        score: r.score,
      })),
      null,
      2
    )
  },
}

const getBeats: ToolDef = {
  name: 'arcs_get_beats',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'retrieving story beats',
  intent: 'Get all story beats with timestamps and emotional context',
  params: {
    type: 'object',
    properties: {
      limit: {
        type: 'number',
        description: 'Maximum number of beats to return',
        minimum: 1,
        maximum: 100,
      },
      offset: {
        type: 'number',
        description: 'Offset for pagination',
        minimum: 0,
      },
    },
  },
  async execute(args) {
    const data = readArcData()
    const limit = Number(args.limit ?? 20)
    const offset = Number(args.offset ?? 0)

    const beats = data.storyArc.beats.slice(offset, offset + limit)

    return JSON.stringify(
      {
        total: data.storyArc.beats.length,
        returned: beats.length,
        phase: data.storyArc.phase,
        beats: beats.map((b) => ({
          id: b.id,
          timestamp: b.timestamp,
          tension: b.tension,
          valence: b.valence,
          arousal: b.arousal,
          dominantEmotion: b.dominantEmotion,
          notes: b.notes,
          relatedCharacters: b.relatedCharacters,
        })),
      },
      null,
      2
    )
  },
}

const getArcPromptInjection: ToolDef = {
  name: 'arcs_get_prompt_injection',
  group: 'arcs',
  category: 'Arts & Narrative',
  needsWorkspace: false,
  activity: () => 'generating prompt injection',
  intent: 'Get current emotional state for prompt injection (for AI storytelling)',
  params: {
    type: 'object',
    properties: {
      includeDetails: {
        type: 'boolean',
        description: 'Include detailed emotional metrics',
      },
    },
  },
  async execute(args) {
    const data = readArcData()
    const tensionLevel = getTensionLevel(data.currentEmotionalState.tension)
    const phase = ARC_PHASES[data.storyArc.phase]
    const includeDetails = args.includeDetails === true

    let injection = `\n[EMOTIONAL STATE: Tension is ${tensionLevel.label.toLowerCase()} (${Math.round(
      data.currentEmotionalState.tension * 100
    )}%). `
    injection += `Story is in ${phase.label} phase. `

    if (data.currentEmotionalState.tension > 0.7) {
      injection += 'This is an intense moment - maintain or escalate the drama.'
    } else if (data.currentEmotionalState.tension < 0.3) {
      injection += 'This is a calm moment - good for character development or setup.'
    }

    injection += ']'

    if (includeDetails) {
      injection += `\n[EMOTIONAL METRICS: Valence=${data.currentEmotionalState.valence.toFixed(
        2
      )}, Arousal=${data.currentEmotionalState.arousal.toFixed(2)}, Dominant emotion=${data.currentEmotionalState.dominantEmotion}]`
    }

    return JSON.stringify({ prompt: injection, state: data.currentEmotionalState, phase: phase.label }, null, 2)
  },
}

// ============================================================================
// Export
// ============================================================================

export const ARC_TOOLS = [
  getArcState,
  updateTension,
  setArcPhase,
  updateEmotionalState,
  addCharacterRelationship,
  searchRelationshipsTool,
  getBeats,
  getArcPromptInjection,
]
