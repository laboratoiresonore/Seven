/**
 * Read-only bridges to sibling Seven modules (`foreshadow` and `arcs`) using ONLY
 * their exported surfaces. Never edits or writes to sibling module storage.
 */

import type { ToolContext, ToolDef, ToolOutput } from '../../engine/tools/types'
import { sdk } from '../../engine/modules/sdk'
import * as foreshadowModule from '../foreshadow/index'
import { ARC_TOOLS, ARC_PHASES } from '../arcs/tools'
import { sanitizeId, sanitizeLabel } from './graph'

export interface ForeshadowClueSnapshot {
  id: string
  kind: 'foreshadowing' | 'mystery'
  foreshadowType?: string
  label: string
  cluesFound?: number
  cluesNeeded?: number
  canBeSolved?: boolean
  plantedAt?: string
}

export interface ForeshadowSnapshot {
  available: boolean
  clues: ForeshadowClueSnapshot[]
}

export interface ArcBeatSnapshot {
  id: string
  timestamp: string
  tension?: number
  dominantEmotion?: string
}

export interface ArcSnapshot {
  available: boolean
  phase: string
  phaseKey: string
  tension: number
  progressPercent: number
  beatsCount: number
  beats: ArcBeatSnapshot[]
}

export interface ExternalReaders {
  readForeshadow?: (ctx?: ToolContext) => Promise<ForeshadowSnapshot>
  readArcs?: (ctx?: ToolContext) => Promise<ArcSnapshot>
}

function outputText(res: string | ToolOutput): string {
  return typeof res === 'string' ? res : res.text
}

function minimalContext(ctx?: ToolContext): ToolContext {
  if (ctx) return ctx
  return {
    sessionId: 'gm-readonly',
    workspace: null,
    folders: [],
    groups: ['gm'],
    signal: new AbortController().signal,
    ui: {
      ask: async () => null,
      notify: () => undefined
    },
    permissions: {} as ToolContext['permissions'],
    checkpoints: { save: () => undefined },
    output: () => undefined,
    budget: null,
    agentId: null,
    react: () => undefined,
    panel: {} as ToolContext['panel']
  }
}

/**
 * Inspect `src/modules/foreshadow` strictly through its exported API:
 * 1. If it exports a direct reader function (e.g. `readForeshadowData` or `getUnfiredClues`), call it.
 * 2. Otherwise collect read-only tools from its exported default `ModuleFactory` (`get_planted_foreshadowing`,
 *    `get_active_mysteries`) without creating directories or mutating state.
 */
export async function readForeshadowSnapshot(ctx?: ToolContext): Promise<ForeshadowSnapshot> {
  const mod = foreshadowModule as unknown as Record<string, unknown>

  // Path 1: Direct exported reader function (if present)
  const directReader =
    typeof mod.readForeshadowData === 'function'
      ? (mod.readForeshadowData as () => unknown)
      : typeof mod.getUnfiredClues === 'function'
        ? (mod.getUnfiredClues as () => unknown)
        : null

  if (directReader) {
    try {
      const raw = await Promise.resolve(directReader())
      return parseDirectForeshadow(raw)
    } catch {
      return { available: false, clues: [] }
    }
  }

  // Path 2: Exported default ModuleFactory -> read-only tools
  if (typeof foreshadowModule.default !== 'function') {
    return { available: false, clues: [] }
  }

  try {
    const collected = new Map<string, ToolDef>()
    // Minimal base class stub so instantiating the exported factory has zero filesystem side effects
    class ReadOnlyToolModuleStub {
      define(_tools: { add(tool: ToolDef): void }): void {}
    }
    const stubSdk = { ...sdk, ToolModule: ReadOnlyToolModuleStub } as unknown as typeof sdk
    const Cls = foreshadowModule.default(stubSdk)
    const inst = new (Cls as unknown as new () => { define(t: { add(tool: ToolDef): void }): void })()
    inst.define({
      add: (tool: ToolDef) => {
        collected.set(tool.name, tool)
      }
    })

    const plantedTool = collected.get('get_planted_foreshadowing')
    const mysteriesTool = collected.get('get_active_mysteries')
    if (!plantedTool && !mysteriesTool) {
      return { available: false, clues: [] }
    }

    const toolCtx = minimalContext(ctx)
    const clues: ForeshadowClueSnapshot[] = []

    if (plantedTool) {
      const raw = outputText(await plantedTool.execute({}, toolCtx))
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue
          const r = item as Record<string, unknown>
          const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
          const label = sanitizeLabel(typeof r.description === 'string' ? r.description : id)
          if (!id || !label) continue
          clues.push({
            id,
            kind: 'foreshadowing',
            foreshadowType: typeof r.type === 'string' ? r.type : 'clue',
            label,
            plantedAt: typeof r.plantedAt === 'string' ? r.plantedAt : undefined
          })
        }
      }
    }

    if (mysteriesTool) {
      const raw = outputText(await mysteriesTool.execute({}, toolCtx))
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue
          const r = item as Record<string, unknown>
          const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
          const label = sanitizeLabel(typeof r.title === 'string' ? r.title : id)
          if (!id || !label) continue
          clues.push({
            id,
            kind: 'mystery',
            label,
            cluesFound: typeof r.cluesFound === 'number' ? r.cluesFound : 0,
            cluesNeeded: typeof r.cluesNeeded === 'number' ? r.cluesNeeded : 1,
            canBeSolved: r.canBeSolved === true
          })
        }
      }
    }

    return { available: true, clues }
  } catch {
    return { available: false, clues: [] }
  }
}

function parseDirectForeshadow(raw: unknown): ForeshadowSnapshot {
  const clues: ForeshadowClueSnapshot[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const r = item as Record<string, unknown>
      if (r.status && r.status !== 'planted' && r.status !== 'active') continue
      const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
      const label = sanitizeLabel(String(r.description ?? r.title ?? id))
      if (!id || !label) continue
      clues.push({
        id,
        kind: r.kind === 'mystery' ? 'mystery' : 'foreshadowing',
        foreshadowType: typeof r.type === 'string' ? r.type : 'clue',
        label,
        plantedAt: typeof r.plantedAt === 'string' ? r.plantedAt : undefined
      })
    }
    return { available: true, clues }
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    if (Array.isArray(obj.foreshadowingElements)) {
      for (const item of obj.foreshadowingElements) {
        if (!item || typeof item !== 'object') continue
        const r = item as Record<string, unknown>
        if (r.status !== 'planted') continue
        const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
        const label = sanitizeLabel(String(r.description ?? id))
        if (!id || !label) continue
        clues.push({
          id,
          kind: 'foreshadowing',
          foreshadowType: typeof r.type === 'string' ? r.type : 'clue',
          label,
          plantedAt: typeof r.plantedAt === 'string' ? r.plantedAt : undefined
        })
      }
    }
    if (Array.isArray(obj.activeMysteries)) {
      for (const item of obj.activeMysteries) {
        if (!item || typeof item !== 'object') continue
        const r = item as Record<string, unknown>
        if (r.status !== 'active') continue
        const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
        const label = sanitizeLabel(String(r.title ?? id))
        if (!id || !label) continue
        clues.push({
          id,
          kind: 'mystery',
          label,
          cluesFound: Array.isArray(r.cluesFound) ? r.cluesFound.length : 0,
          canBeSolved: r.canBeSolved === true
        })
      }
    }
    return { available: true, clues }
  }

  return { available: false, clues: [] }
}

function resolvePhaseKey(labelOrKey: string): string {
  const lower = labelOrKey.trim().toLowerCase()
  for (const [key, info] of Object.entries(ARC_PHASES)) {
    if (key === lower || info.label.toLowerCase() === lower) return key
  }
  return lower.replace(/\s+/g, '_') || 'exposition'
}

/**
 * Inspect `src/modules/arcs` strictly through its exported `ARC_TOOLS`
 * (`arcs_get_state` and `arcs_get_beats`).
 */
export async function readArcSnapshot(ctx?: ToolContext): Promise<ArcSnapshot> {
  const stateTool = ARC_TOOLS.find((t) => t.name === 'arcs_get_state')
  const beatsTool = ARC_TOOLS.find((t) => t.name === 'arcs_get_beats')
  if (!stateTool) {
    return {
      available: false,
      phase: 'Exposition',
      phaseKey: 'exposition',
      tension: 0.5,
      progressPercent: 0,
      beatsCount: 0,
      beats: []
    }
  }

  try {
    const toolCtx = minimalContext(ctx)
    const stateRaw = outputText(await stateTool.execute({}, toolCtx))
    const state = JSON.parse(stateRaw) as Record<string, unknown>

    let beats: ArcBeatSnapshot[] = []
    if (beatsTool) {
      const beatsRaw = outputText(await beatsTool.execute({ limit: 20, offset: 0 }, toolCtx))
      const beatsObj = JSON.parse(beatsRaw) as Record<string, unknown>
      if (Array.isArray(beatsObj.beats)) {
        beats = beatsObj.beats
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .map((b) => ({
            id: sanitizeId(typeof b.id === 'string' ? b.id : 'beat'),
            timestamp: typeof b.timestamp === 'string' ? b.timestamp : '',
            tension: typeof b.tension === 'number' && Number.isFinite(b.tension) ? b.tension : undefined,
            dominantEmotion: typeof b.dominantEmotion === 'string' ? sanitizeLabel(b.dominantEmotion, 24) : undefined
          }))
      }
    }

    const phase = typeof state.phase === 'string' ? state.phase : 'Exposition'
    return {
      available: true,
      phase,
      phaseKey: resolvePhaseKey(phase),
      tension: typeof state.tension === 'number' && Number.isFinite(state.tension) ? state.tension : 0.5,
      progressPercent:
        typeof state.progressPercent === 'number' && Number.isFinite(state.progressPercent)
          ? state.progressPercent
          : 0,
      beatsCount: typeof state.beatsCount === 'number' && Number.isFinite(state.beatsCount) ? state.beatsCount : beats.length,
      beats
    }
  } catch {
    return {
      available: false,
      phase: 'Exposition',
      phaseKey: 'exposition',
      tension: 0.5,
      progressPercent: 0,
      beatsCount: 0,
      beats: []
    }
  }
}
