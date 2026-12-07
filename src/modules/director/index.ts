import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { isPaused } from '../../engine/safety/weaverCare'

// Tension levels
const TENSION_MIN = 0
const TENSION_MAX = 10

// Scene phases
const PHASES = {
  INTRO: 'intro',
  RISING: 'rising',
  CLIMAX: 'climax',
  FALLING: 'falling',
  RESOLUTION: 'resolution'
} as const

type ScenePhase = (typeof PHASES)[keyof typeof PHASES]
const PHASE_LIST: ScenePhase[] = Object.values(PHASES)

// Structured beat signals (labels only; no raw text is stored)
const BEAT_KINDS = ['conflict', 'revelation', 'sacrifice', 'reversal', 'respite', 'bonding', 'discovery', 'other'] as const
type BeatKind = (typeof BEAT_KINDS)[number]
function isBeatKind(v: string): v is BeatKind {
  return (BEAT_KINDS as readonly string[]).includes(v)
}
function isPhase(v: string): v is ScenePhase {
  return (PHASE_LIST as readonly string[]).includes(v)
}

// Scene state
interface SceneState {
  phase: ScenePhase
  tension: number
  beats: number
  lastBeat?: BeatKind
}

// Tension curve
interface TensionCurve {
  points: { timestamp: string; tension: number }[]
  lastUpdate: string
}

// Story state
interface StoryState {
  currentScene: SceneState
  tensionCurve: TensionCurve
  sceneCount: number
}

// Default state
function defaultState(): StoryState {
  return {
    currentScene: { phase: PHASES.INTRO, tension: 0, beats: 0 },
    tensionCurve: { points: [], lastUpdate: new Date().toISOString() },
    sceneCount: 0
  }
}

// Persisted state file
const STORAGE_FILE = 'director-state.json'

// Helper: save state
function saveState(files: { writeText: (name: string, text: string) => void }, state: StoryState): void {
  files.writeText(STORAGE_FILE, JSON.stringify(state, null, 2))
}

// Helper: load state
function loadState(files: { exists: (name: string) => boolean; readText: (name: string) => string }): StoryState {
  try {
    if (!files.exists(STORAGE_FILE)) {
      return defaultState()
    }
    const raw = files.readText(STORAGE_FILE)
    const parsed = JSON.parse(raw) as StoryState
    // Validate structure
    if (!parsed.currentScene || !parsed.tensionCurve || !Array.isArray(parsed.tensionCurve.points)) {
      return defaultState()
    }
    return parsed
  } catch {
    return defaultState()
  }
}

// Helper: clamp tension
function clampTension(tension: number): number {
  return Math.max(TENSION_MIN, Math.min(TENSION_MAX, tension))
}

// Helper: get phase from tension
function getPhase(tension: number): ScenePhase {
  if (tension <= 3) return PHASES.INTRO
  if (tension <= 6) return PHASES.RISING
  if (tension <= 8) return PHASES.CLIMAX
  return PHASES.FALLING
}

const CALM_BEATS = [
  'Slow the pace: a quiet moment between characters',
  'Let a character rest or reflect',
  'Offer a gentle, low-stakes choice',
  'Shift to warmth, humour or a small discovery'
]
const CALM_COMPLICATIONS = ['A small, harmless surprise', 'A friendly interruption', 'A puzzle with no danger']

// Helper: suggest next beat based on phase
function suggestNextBeat(phase: ScenePhase, pick: number, careTier: number): string {
  if (careTier >= 1) return CALM_BEATS[pick % CALM_BEATS.length]
  const beats: Record<ScenePhase, string[]> = {
    intro: [
      'Introduce a minor complication or hint of trouble',
      'Show a character\'s hidden motivation',
      'Establish a new relationship or reveal tension',
      'Present a choice with subtle consequences'
    ],
    rising: [
      'Introduce a new obstacle that raises stakes',
      'Reveal information that changes the situation',
      'Create a time pressure or ticking clock',
      'Introduce an unexpected ally or enemy'
    ],
    climax: [
      'Bring two forces into direct conflict',
      'Force a character to make a major sacrifice',
      'Reveal a secret that changes everything',
      'Create a moment of highest intensity'
    ],
    falling: [
      'Show consequences of the climax',
      'Introduce a new complication before resolution',
      'Give characters time to reflect',
      'Plant seeds for future storylines'
    ],
    resolution: [
      'Resolve remaining loose ends',
      'Show the new status quo',
      'Introduce a hint of what comes next',
      'Provide closure with a final beat'
    ]
  }

  const options = beats[phase]
  return options[pick % options.length]
}

const CARE_PROP = {
  care_tier: { type: 'number', minimum: 0, maximum: 2, description: 'Current Weaver Care tier; >=1 yields only calm, non-escalating suggestions' }
}
function careTierOf(params: Record<string, unknown>): number {
  const n = Number(params.care_tier)
  return Number.isFinite(n) ? n : 0
}

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    private state: StoryState = defaultState()

    async init(): Promise<void> {
      this.state = loadState(this.files)
    }

    define(tools: { add(tool: ToolDef): void }): void {
      // Helper to create a tool
      const add = (name: string, description: string, properties: Record<string, unknown>, execute: (params: Record<string, unknown>) => string) =>
        tools.add({
          name,
          group: 'director',
          needsWorkspace: false,
          description,
          params: { type: 'object', properties } as ToolDef['params'],
          execute: async (params, ctx) => {
            // Weaver Care check: block if paused
            if (isPaused(ctx.sessionId)) {
              throw new sdk.ToolError('Director tools are disabled while Weaver Care is paused')
            }
            return execute(params)
          }
        })

      // ============== TENSION MANAGEMENT ==============

      // Get current tension
      add(
        'director_get_tension',
        'Get the current tension level (0-10)',
        {},
        () => {
          return `Current tension: ${this.state.currentScene.tension}/10 (Phase: ${this.state.currentScene.phase.toUpperCase()})`
        }
      )

      // Set tension directly
      add(
        'director_set_tension',
        'Set tension to a specific value (0-10)',
        {
          tension: { type: 'number', minimum: 0, maximum: 10, description: 'Tension level (0-10)' }
        },
        (params) => {
          const tension = clampTension(Number(params.tension))
          this.state.currentScene.tension = tension
          this.state.currentScene.phase = getPhase(tension)
          saveState(this.files, this.state)
          return `Tension set to ${tension}/10 (Phase: ${this.state.currentScene.phase.toUpperCase()})`
        }
      )

      // Update tension by delta
      add(
        'director_update_tension',
        'Update tension by a delta value (+/-)',
        {
          delta: { type: 'number', description: 'Change in tension (positive or negative)' }
        },
        (params) => {
          const delta = Number(params.delta)
          const oldTension = this.state.currentScene.tension
          const newTension = clampTension(oldTension + delta)

          this.state.currentScene.tension = newTension
          this.state.currentScene.phase = getPhase(newTension)

          // Record in tension curve
          this.state.tensionCurve.points.push({
            timestamp: new Date().toISOString(),
            tension: newTension
          })
          // Keep only last 100 points
          if (this.state.tensionCurve.points.length > 100) {
            this.state.tensionCurve.points = this.state.tensionCurve.points.slice(-100)
          }
          this.state.tensionCurve.lastUpdate = new Date().toISOString()

          saveState(this.files, this.state)

          return `Tension updated: ${oldTension} → ${newTension}/10 (Phase: ${this.state.currentScene.phase.toUpperCase()})`
        }
      )

      // Record a scene beat
      add(
        'director_record_beat',
        'Record a story beat as a structured signal (kind label + tension delta); free text is never stored',
        {
          kind: { type: 'string', enum: [...BEAT_KINDS], description: 'Beat kind label' },
          tension_delta: { type: 'number', description: 'Optional tension change (default: +0)' }
        },
        (params) => {
          const kindRaw = String(params.kind ?? 'other')
          const beat: BeatKind = isBeatKind(kindRaw) ? kindRaw : 'other'
          const tensionDelta = Number(params.tension_delta) || 0

          this.state.currentScene.beats += 1
          this.state.currentScene.lastBeat = beat

          // Apply tension change
          const oldTension = this.state.currentScene.tension
          const newTension = clampTension(oldTension + tensionDelta)

          this.state.currentScene.tension = newTension
          this.state.currentScene.phase = getPhase(newTension)

          // Record in tension curve
          this.state.tensionCurve.points.push({
            timestamp: new Date().toISOString(),
            tension: newTension
          })
          if (this.state.tensionCurve.points.length > 100) {
            this.state.tensionCurve.points = this.state.tensionCurve.points.slice(-100)
          }
          this.state.tensionCurve.lastUpdate = new Date().toISOString()

          saveState(this.files, this.state)

          let output = `Beat recorded: "${beat}"\n`
          if (tensionDelta !== 0) {
            output += `Tension: ${oldTension} → ${newTension}/10 (Phase: ${this.state.currentScene.phase.toUpperCase()})`
          }
          return output
        }
      )

      // ============== SCENE SUGGESTIONS ==============

      // Get current scene phase
      add(
        'director_get_phase',
        'Get the current scene phase and phase-appropriate suggestions',
        CARE_PROP,
        (params) => {
          const phase = this.state.currentScene.phase
          const tension = this.state.currentScene.tension
          const suggestion = suggestNextBeat(phase, this.state.currentScene.beats + this.state.sceneCount, careTierOf(params))

          return `Phase: ${phase.toUpperCase()}\nTension: ${tension}/10\nSuggestion: ${suggestion}`
        }
      )

      // Get tension curve (recent history)
      add(
        'director_get_tension_curve',
        'Get recent tension history (last 10 points)',
        {},
        () => {
          const points = this.state.tensionCurve.points.slice(-10)
          if (points.length === 0) {
            return 'No tension history yet'
          }

          let output = 'Recent tension history:\n'
          for (const point of points) {
            output += `  ${point.timestamp}: ${point.tension}/10\n`
          }
          return output.trim()
        }
      )

      // Suggest scene progression
      add(
        'director_suggest_beat',
        'Get a suggestion for the next story beat based on current phase',
        CARE_PROP,
        (params) => {
          const phase = this.state.currentScene.phase
          const tension = this.state.currentScene.tension
          const suggestion = suggestNextBeat(phase, this.state.currentScene.beats + this.state.sceneCount, careTierOf(params))

          return `For ${phase.toUpperCase()} phase (tension ${tension}/10):\n${suggestion}`
        }
      )

      // Suggest complication based on tension
      add(
        'director_suggest_complication',
        'Get a complication suggestion based on tension level and phase',
        CARE_PROP,
        (params) => {
          const phase = this.state.currentScene.phase
          const tension = this.state.currentScene.tension

          // Complication suggestions by tension tier
          const tiers = [
            { min: 0, max: 3, suggestions: ['A minor distraction', 'A small obstacle', 'A subtle hint of danger'] },
            { min: 3, max: 6, suggestions: ['An unexpected obstacle', 'A revelation that complicates things', 'A rival appears'] },
            { min: 6, max: 8, suggestions: ['A high-stakes choice', 'A major obstacle', 'An unexpected ally or enemy'] },
            { min: 8, max: 10, suggestions: ['A devastating complication', 'A life-threatening situation', 'A secret revealed at high cost'] }
          ]

          const tier = tiers.find(t => tension >= t.min && tension <= t.max)
          const suggestions = tier ? tier.suggestions : ['Something unexpected happens']

          const pool = careTierOf(params) >= 1 ? CALM_COMPLICATIONS : suggestions
          const complication = pool[(this.state.currentScene.beats + this.state.sceneCount) % pool.length]

          return `At tension ${tension}/10 (${phase.toUpperCase()}):\n${complication}`
        }
      )

      // ============== SCENE CONTROL ==============

      // Start new scene
      add(
        'director_new_scene',
        'Start a new scene, optionally specifying phase and tension',
        {
          phase: { type: 'string', enum: PHASE_LIST, description: 'Starting phase (optional)' },
          tension: { type: 'number', minimum: 0, maximum: 10, description: 'Starting tension (optional, default: 0)' }
        },
        (params) => {
          this.state.sceneCount += 1

          const startingPhase = (() => { const p = String(params.phase ?? '').toLowerCase(); return isPhase(p) ? p : PHASES.INTRO })()
          const startingTension = params.tension !== undefined ? Number(params.tension) : 0

          this.state.currentScene = {
            phase: startingPhase,
            tension: clampTension(startingTension),
            beats: 0
          }

          // Record in tension curve
          this.state.tensionCurve.points.push({
            timestamp: new Date().toISOString(),
            tension: this.state.currentScene.tension
          })
          if (this.state.tensionCurve.points.length > 100) {
            this.state.tensionCurve.points = this.state.tensionCurve.points.slice(-100)
          }
          this.state.tensionCurve.lastUpdate = new Date().toISOString()

          saveState(this.files, this.state)

          return `New scene started: ${startingPhase.toUpperCase()} phase, tension ${this.state.currentScene.tension}/10`
        }
      )

      // Reset state (for testing)
      add(
        'director_reset',
        'Reset all director state (for testing or fresh start)',
        {},
        () => {
          this.state = defaultState()
          saveState(this.files, this.state)
          return 'Director state reset to default'
        }
      )
    }
  }

export default factory
