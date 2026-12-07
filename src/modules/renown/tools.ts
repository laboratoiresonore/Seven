import type { ToolDef } from '../../engine/tools/types'
import { readJson, writeJson } from '../../engine/util/fs'
import { dataRoot } from '../../engine/util/paths'
import { isPaused } from '../../engine/safety/weaverCare'
import path from 'node:path'
import {
  CATEGORIES, emptyState, addRenown, changeStanding, getStanding, awardTitle, setActiveTitle,
  setDeitiesEnabled, changeFavour, report,
} from './renown-impl'
import type { RenownState } from './renown-impl'

const STORE_DIR = path.join(dataRoot, 'renown')

function fileFor(sessionId: string): string {
  const safe = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'default'
  return path.join(STORE_DIR, `${safe}.json`)
}
function load(sessionId: string): RenownState {
  return { ...emptyState(), ...readJson<Partial<RenownState>>(fileFor(sessionId), {}) }
}
function save(sessionId: string, s: RenownState): void {
  writeJson(fileFor(sessionId), s)
}
const PAUSED = 'Weaver Care paused.'

export const addRenownTool: ToolDef = {
  name: 'add_renown',
  group: 'renown',
  needsWorkspace: false,
  description: `Add or subtract renown points in a category (${CATEGORIES.join(', ')}). Reports tier-ups.`,
  params: {
    type: 'object',
    properties: {
      category: { type: 'string', description: 'Renown category' },
      points: { type: 'number', description: 'Points (-1000..1000)' },
      why: { type: 'string', description: 'Short reason label' },
    },
    required: ['category', 'points'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = addRenown(s, args.category, args.points, args.why)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const changeStandingTool: ToolDef = {
  name: 'change_standing',
  group: 'renown',
  needsWorkspace: false,
  description: 'Shift the player\'s standing with a faction (use its faction id) or place by delta (-100..100).',
  params: {
    type: 'object',
    properties: {
      kind: { type: 'string', description: 'faction or place' },
      id: { type: 'string', description: 'Faction id or place label' },
      delta: { type: 'number', description: 'Change -100..100' },
      why: { type: 'string', description: 'Short reason label' },
    },
    required: ['id', 'delta'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = changeStanding(s, args.kind, args.id, args.delta, args.why)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const getStandingTool: ToolDef = {
  name: 'get_standing',
  group: 'renown',
  needsWorkspace: false,
  description: 'Get standing with one faction or place.',
  params: {
    type: 'object',
    properties: { kind: { type: 'string', description: 'faction or place' }, id: { type: 'string', description: 'Faction id or place label' } },
    required: ['id'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    return JSON.stringify(getStanding(load(ctx.sessionId), args.kind, args.id) ?? { standing: 'unknown' })
  },
}

export const awardTitleTool: ToolDef = {
  name: 'award_title',
  group: 'renown',
  needsWorkspace: false,
  description: 'Award a title (short label) optionally tied to a faction/place; activate=false to keep current title.',
  params: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short title label' },
      scope: { type: 'string', description: 'Optional faction/place id' },
      activate: { type: 'boolean', description: 'Make it the active title (default true)' },
    },
    required: ['title'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = awardTitle(s, args.title, args.scope, args.activate !== false)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const setTitleTool: ToolDef = {
  name: 'set_title',
  group: 'renown',
  needsWorkspace: false,
  description: 'Switch the active title to one already earned.',
  params: { type: 'object', properties: { title: { type: 'string', description: 'Earned title label' } }, required: ['title'] },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = setActiveTitle(s, args.title)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const renownReportTool: ToolDef = {
  name: 'renown_report',
  group: 'renown',
  needsWorkspace: false,
  description: 'Report renown tier, progress, standings, titles and (if enabled) deity favour.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    return JSON.stringify(report(load(ctx.sessionId)), null, 2)
  },
}

export const configureDeitiesTool: ToolDef = {
  name: 'configure_deities',
  group: 'renown',
  needsWorkspace: false,
  description: 'Enable or disable the optional deity favour track (off by default; only for settings with active gods).',
  params: { type: 'object', properties: { enabled: { type: 'boolean', description: 'true to enable' } }, required: ['enabled'] },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const on = setDeitiesEnabled(s, args.enabled)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, deitiesEnabled: on })
  },
}

export const changeFavourTool: ToolDef = {
  name: 'change_favour',
  group: 'renown',
  needsWorkspace: false,
  description: 'Shift a deity\'s favour toward the player (-100..100). Requires configure_deities enabled.',
  params: {
    type: 'object',
    properties: {
      deity: { type: 'string', description: 'Deity id/label' },
      delta: { type: 'number', description: 'Change -100..100' },
      why: { type: 'string', description: 'Short reason label' },
    },
    required: ['deity', 'delta'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = changeFavour(s, args.deity, args.delta, args.why)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const renownTools: ToolDef[] = [
  addRenownTool, changeStandingTool, getStandingTool, awardTitleTool, setTitleTool,
  renownReportTool, configureDeitiesTool, changeFavourTool,
]
