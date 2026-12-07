import fs from 'node:fs'
import path from 'node:path'
import { classifyTurn, type CareConfig } from '../../engine/safety/weaverCare'

export const MAX_EFFECTS = 50
export const MAX_DURATION_TURNS = 200
export const MAX_LABEL_LEN = 40

export interface EffectPreset {
  id: string
  label: string
  defaultDuration: number
  /** Intensity lost per tick. */
  decayPerTurn: number
  /** Narrative perception hints by band. */
  modifiers: { low: string; mid: string; high: string }
}

export const PRESETS: Record<string, EffectPreset> = {
  intoxication: {
    id: 'intoxication',
    label: 'Intoxication',
    defaultDuration: 8,
    decayPerTurn: 0.1,
    modifiers: {
      low: 'Loosened inhibitions, warm and talkative, slightly bolder than usual.',
      mid: 'Slurred speech, clumsy movements, impaired judgment, emotions run high.',
      high: 'Barely coherent, stumbling, heavy memory gaps, very poor decisions.'
    }
  },
  fatigue: {
    id: 'fatigue',
    label: 'Fatigue',
    defaultDuration: 12,
    decayPerTurn: 0.05,
    modifiers: {
      low: 'Slightly slow to react, yawning, shorter patience.',
      mid: 'Sluggish reactions, lapses in attention, irritable.',
      high: 'Exhausted, struggles to stay alert, mistakes likely, needs rest.'
    }
  },
  fear: {
    id: 'fear',
    label: 'Fear',
    defaultDuration: 6,
    decayPerTurn: 0.15,
    modifiers: {
      low: 'Uneasy, watchful, startles at small sounds.',
      mid: 'Racing pulse, shaky voice, drawn to flee or freeze.',
      high: 'Gripped by terror, acts on panic, hard to reason with.'
    }
  },
  inspired: {
    id: 'inspired',
    label: 'Inspired',
    defaultDuration: 6,
    decayPerTurn: 0.1,
    modifiers: {
      low: 'Quietly motivated, ideas come easily.',
      mid: 'Energised and confident, quick insights, rallies others.',
      high: 'Brimming with purpose, bold and brilliant, may overreach.'
    }
  }
}

export type EffectBand = 'low' | 'mid' | 'high'

export interface StatusEffect {
  id: string
  character: string
  effect: string
  preset: boolean
  intensity: number
  remainingTurns: number
  appliedTurn: number
}

export interface EffectsState {
  turn: number
  effects: StatusEffect[]
}

export class EffectError extends Error {
  constructor(
    message: string,
    readonly reason: 'invalid' | 'weaver_care' | 'cap'
  ) {
    super(message)
    this.name = 'EffectError'
  }
}

/** Offline stub so safety checks never touch the network; only the hard-trigger path can yield tier 2. */
const OFFLINE_CARE: CareConfig = {
  enabled: true,
  baseUrl: 'http://localhost:0/v1',
  model: 'none',
  timeoutMs: 1,
  fetchImpl: async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: '0' } }] }), { status: 200 })
}

/** Normalise a free label to a short lowercase form. Returns null if unusable. */
export function sanitizeLabel(raw: string): string | null {
  const s = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, ' ')
    .replace(/[\s_]+/g, ' ')
    .trim()
  if (!s || s.length > MAX_LABEL_LEN) return null
  if (s.split(' ').length > 3) return null
  return s
}

/**
 * Weaver Care gate for effect names: reuses the engine hard-trigger list through classifyTurn
 * (never copied). Checks the bare label and first-person framings, with an offline judge stub.
 */
export async function isEffectNameSafe(name: string): Promise<boolean> {
  for (const probe of [name, `i want to ${name}`, `i am ${name}`]) {
    const verdict = await classifyTurn(probe, OFFLINE_CARE)
    if (verdict.tier === 2 || verdict.tier === 'UNAVAILABLE') return false
  }
  return true
}

export function bandFor(intensity: number): EffectBand {
  if (intensity < 0.34) return 'low'
  if (intensity < 0.67) return 'mid'
  return 'high'
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.round(Math.min(1, Math.max(0, n)) * 100) / 100
}

export function modifierFor(effect: StatusEffect): string {
  const preset = effect.preset ? PRESETS[effect.effect] : undefined
  if (preset) return preset.modifiers[bandFor(effect.intensity)]
  return `Under the influence of ${effect.effect} (${bandFor(effect.intensity)} intensity); reflect it lightly in behaviour.`
}

export function emptyState(): EffectsState {
  return { turn: 0, effects: [] }
}

export async function applyEffect(
  state: EffectsState,
  input: { character: string; effect: string; intensity?: number; durationTurns?: number }
): Promise<StatusEffect> {
  const character = sanitizeLabel(input.character)
  if (!character) throw new EffectError('character must be a short label (1-3 words)', 'invalid')
  const effect = sanitizeLabel(input.effect)
  if (!effect) throw new EffectError('effect must be a short label (1-3 words)', 'invalid')
  if (!(await isEffectNameSafe(effect))) {
    throw new EffectError('Effect name rejected by Weaver Care: effects cannot describe self-harm.', 'weaver_care')
  }
  const preset = PRESETS[effect]
  const intensity = clamp01(input.intensity ?? 0.5)
  if (intensity <= 0) throw new EffectError('intensity must be greater than 0', 'invalid')
  const rawDuration = input.durationTurns ?? preset?.defaultDuration ?? 5
  if (!Number.isFinite(rawDuration) || rawDuration < 1) throw new EffectError('duration_turns must be >= 1', 'invalid')
  const duration = Math.min(MAX_DURATION_TURNS, Math.floor(rawDuration))

  const existing = state.effects.find((e) => e.character === character && e.effect === effect)
  if (existing) {
    existing.intensity = clamp01(existing.intensity + intensity)
    existing.remainingTurns = Math.max(existing.remainingTurns, duration)
    return existing
  }
  if (state.effects.length >= MAX_EFFECTS) throw new EffectError(`effect cap reached (${MAX_EFFECTS})`, 'cap')
  const created: StatusEffect = {
    id: `fx_${state.turn}_${character.replace(/ /g, '-')}_${effect.replace(/ /g, '-')}`,
    character,
    effect,
    preset: preset !== undefined,
    intensity,
    remainingTurns: duration,
    appliedTurn: state.turn
  }
  state.effects.push(created)
  return created
}

export interface TickResult {
  turn: number
  active: StatusEffect[]
  expired: StatusEffect[]
}

/** Advance one turn: decay intensity, count down duration, remove expired effects. */
export function tickEffects(state: EffectsState): TickResult {
  state.turn += 1
  const expired: StatusEffect[] = []
  const active: StatusEffect[] = []
  for (const e of state.effects) {
    const decay = PRESETS[e.effect]?.decayPerTurn ?? 0.1
    e.remainingTurns -= 1
    e.intensity = clamp01(e.intensity - decay)
    if (e.remainingTurns <= 0 || e.intensity <= 0) expired.push(e)
    else active.push(e)
  }
  state.effects = active
  return { turn: state.turn, active: [...active], expired }
}

export function listEffects(state: EffectsState, character?: string): StatusEffect[] {
  const who = character ? sanitizeLabel(character) : null
  if (character && !who) return []
  return state.effects.filter((e) => !who || e.character === who)
}

export function clearEffect(state: EffectsState, character: string, effect?: string): number {
  const who = sanitizeLabel(character)
  if (!who) return 0
  const what = effect ? sanitizeLabel(effect) : null
  if (effect && !what) return 0
  const before = state.effects.length
  state.effects = state.effects.filter((e) => !(e.character === who && (!what || e.effect === what)))
  return before - state.effects.length
}

export class EffectsStore {
  private readonly file: string
  constructor(dataDir: string) {
    this.file = path.join(dataDir, 'effects.json')
  }

  load(): EffectsState {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<EffectsState>
      return {
        turn: typeof parsed.turn === 'number' ? parsed.turn : 0,
        effects: Array.isArray(parsed.effects) ? parsed.effects.slice(-MAX_EFFECTS) : []
      }
    } catch {
      return emptyState()
    }
  }

  save(state: EffectsState): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    fs.writeFileSync(this.file, JSON.stringify(state, null, 2))
  }
}
