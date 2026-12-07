import { ToolBlocked, ToolError, str, type ToolContext, type ToolDef } from '../../engine/tools/types'
import { isPaused } from '../../engine/safety/weaverCare'
import {
  EffectError,
  EffectsStore,
  PRESETS,
  applyEffect,
  clearEffect,
  listEffects,
  modifierFor,
  tickEffects,
  type StatusEffect
} from './effects'

export function assertWeaverCareActive(ctx?: Pick<ToolContext, 'sessionId'>): void {
  if (ctx?.sessionId && isPaused(ctx.sessionId)) {
    throw new ToolBlocked(
      'Status effect tools are disabled while the session is paused by Weaver Care.',
      'weaver_care_paused'
    )
  }
}

function num(params: Record<string, unknown>, key: string): number | undefined {
  const v = params[key]
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

function optLabel(params: Record<string, unknown>, key: string): string | undefined {
  const v = params[key]
  return typeof v === 'string' && v.trim() ? v : undefined
}

function view(e: StatusEffect): Record<string, unknown> {
  return {
    id: e.id,
    character: e.character,
    effect: e.effect,
    intensity: e.intensity,
    remainingTurns: e.remainingTurns,
    modifier: modifierFor(e)
  }
}

export interface EffectsToolsOptions {
  dataDir: string
  store?: EffectsStore
}

export function createEffectsTools(options: EffectsToolsOptions): ToolDef[] {
  const store = options.store ?? new EffectsStore(options.dataDir)
  const base = { group: 'effects-status', category: 'Status Effects', needsWorkspace: false, permission: 'none' } as const

  const apply: ToolDef = {
    ...base,
    name: 'apply_effect',
    activity: () => 'applying status effect',
    intent: `Apply a temporary status effect to a character. Presets: ${Object.keys(PRESETS).join(', ')}; or a short custom label. Re-applying stacks intensity.`,
    params: {
      type: 'object',
      properties: {
        character: { type: 'string', description: 'Character label (1-3 words)' },
        effect: { type: 'string', description: 'Preset or short custom effect label' },
        intensity: { type: 'number', description: 'Intensity 0-1 (default 0.5)' },
        duration_turns: { type: 'number', description: 'Turns until expiry (default per preset)' }
      },
      required: ['character', 'effect']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const state = store.load()
      try {
        const e = await applyEffect(state, {
          character: str(params, 'character'),
          effect: str(params, 'effect'),
          intensity: num(params, 'intensity'),
          durationTurns: num(params, 'duration_turns')
        })
        store.save(state)
        return JSON.stringify({ success: true, effect: view(e) }, null, 2)
      } catch (err) {
        if (err instanceof EffectError) throw new ToolError(err.message)
        throw err
      }
    }
  }

  const tick: ToolDef = {
    ...base,
    name: 'tick_effects',
    activity: () => 'advancing status effects one turn',
    intent: 'Advance all status effects by one turn: decay intensity and remove expired effects. Call once per story turn.',
    params: { type: 'object', properties: {} },
    async execute(_params, ctx) {
      assertWeaverCareActive(ctx)
      const state = store.load()
      const result = tickEffects(state)
      store.save(state)
      return JSON.stringify(
        {
          turn: result.turn,
          active: result.active.map(view),
          expired: result.expired.map((e) => ({ character: e.character, effect: e.effect }))
        },
        null,
        2
      )
    }
  }

  const list: ToolDef = {
    ...base,
    name: 'list_effects',
    activity: () => 'listing status effects',
    intent: 'List active status effects (optionally for one character) with perception modifiers.',
    params: {
      type: 'object',
      properties: { character: { type: 'string', description: 'Optional character label filter' } }
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const state = store.load()
      const items = listEffects(state, optLabel(params, 'character'))
      return JSON.stringify({ turn: state.turn, count: items.length, effects: items.map(view) }, null, 2)
    }
  }

  const clear: ToolDef = {
    ...base,
    name: 'clear_effect',
    activity: () => 'clearing status effect',
    intent: 'Remove one effect from a character, or all of their effects when effect is omitted.',
    params: {
      type: 'object',
      properties: {
        character: { type: 'string', description: 'Character label' },
        effect: { type: 'string', description: 'Effect label; omit to clear all for the character' }
      },
      required: ['character']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const state = store.load()
      const removed = clearEffect(state, str(params, 'character'), optLabel(params, 'effect'))
      store.save(state)
      return JSON.stringify({ success: true, removed }, null, 2)
    }
  }

  return [apply, tick, list, clear]
}
