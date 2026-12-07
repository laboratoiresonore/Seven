import type { ToolDef } from '../../engine/tools/types'
import { readJson, writeJson } from '../../engine/util/fs'
import { dataRoot } from '../../engine/util/paths'
import { isPaused } from '../../engine/safety/weaverCare'
import path from 'node:path'
import { MOODS, emptyState, setMood, getMood, trackTheme, themeReport } from './atmosphere-impl'
import type { AtmosphereState } from './atmosphere-impl'

const STORE_DIR = path.join(dataRoot, 'atmosphere')

function fileFor(sessionId: string): string {
  const safe = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'default'
  return path.join(STORE_DIR, `${safe}.json`)
}
function load(sessionId: string): AtmosphereState {
  return readJson<AtmosphereState>(fileFor(sessionId), emptyState())
}
function save(sessionId: string, s: AtmosphereState): void {
  writeJson(fileFor(sessionId), s)
}
const PAUSED = 'Weaver Care paused.'

export const setMoodTool: ToolDef = {
  name: 'set_mood',
  group: 'atmosphere',
  needsWorkspace: false,
  description: 'Set the mood label and intensity (0-1) for a scene. If mood is omitted it is derived from intensity.',
  params: {
    type: 'object',
    properties: {
      scene: { type: 'string', description: 'Short scene label (defaults to current scene)' },
      mood: { type: 'string', description: `Mood label, e.g. ${MOODS.join(', ')}` },
      intensity: { type: 'number', description: 'Intensity 0-1' },
    },
    required: ['intensity'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = setMood(s, args.scene, args.mood, args.intensity)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, ...r })
  },
}

export const getMoodTool: ToolDef = {
  name: 'get_mood',
  group: 'atmosphere',
  needsWorkspace: false,
  description: 'Get the mood and intensity of a scene (default: current scene).',
  params: { type: 'object', properties: { scene: { type: 'string', description: 'Scene label' } } },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const m = getMood(load(ctx.sessionId), args.scene)
    return JSON.stringify(m ?? { mood: null })
  },
}

export const trackThemeTool: ToolDef = {
  name: 'track_theme',
  group: 'atmosphere',
  needsWorkspace: false,
  description: 'Record a theme and its strength (0-1) at the current story beat.',
  params: {
    type: 'object',
    properties: {
      theme: { type: 'string', description: 'Short theme label, e.g. betrayal' },
      strength: { type: 'number', description: 'Strength 0-1' },
    },
    required: ['theme'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    const s = load(ctx.sessionId)
    const r = trackTheme(s, args.theme, args.strength)
    if ('error' in r) return JSON.stringify(r)
    save(ctx.sessionId, s)
    return JSON.stringify({ success: true, theme: r.theme, mentions: r.beats.length })
  },
}

export const themeReportTool: ToolDef = {
  name: 'theme_report',
  group: 'atmosphere',
  needsWorkspace: false,
  description: 'Report how themes and mood have shifted across story beats.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return PAUSED
    return JSON.stringify(themeReport(load(ctx.sessionId)), null, 2)
  },
}

export const atmosphereTools: ToolDef[] = [setMoodTool, getMoodTool, trackThemeTool, themeReportTool]
