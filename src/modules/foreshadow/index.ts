import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { readJson, writeJson } from '../../engine/util/fs'
import { dataRoot } from '../../engine/util/paths'
import { isPaused } from '../../engine/safety/weaverCare'
import fs from 'node:fs'
import path from 'node:path'

export const FORESHADOW_TYPES = {
  clue: { label: 'Clue', description: 'Evidence pointing toward a truth' },
  red_herring: { label: 'Red Herring', description: 'Misleading information' },
  chekhov: { label: "Chekhov's Gun", description: 'Element that must be used later' },
  prophecy: { label: 'Prophecy', description: 'Prediction of future events' },
  symbol: { label: 'Symbol', description: 'Recurring symbolic element' },
  callback: { label: 'Callback Setup', description: 'Setup for future reference' },
} as const

export type ForeshadowType = keyof typeof FORESHADOW_TYPES

export const MYSTERY_COMPLEXITY = {
  simple: { label: 'Simple', cluesNeeded: 1 },
  moderate: { label: 'Moderate', cluesNeeded: 3 },
  complex: { label: 'Complex', cluesNeeded: 5 },
  epic: { label: 'Epic', cluesNeeded: 8 },
} as const

export type MysteryComplexity = keyof typeof MYSTERY_COMPLEXITY

export interface ForeshadowElement {
  id: string
  type: ForeshadowType
  description: string
  context?: string
  linkedMystery?: string
  plantedAt: string
  status: 'planted' | 'paid_off' | 'revealed'
  payoffs: { description: string; timestamp: string }[]
}

export interface Mystery {
  id: string
  title: string
  description: string
  complexity: MysteryComplexity
  createdAt: string
  status: 'active' | 'solved'
  cluesFound: { id: string; description: string; foundAt: string }[]
  suspects: string[]
  theories: string[]
  canBeSolved?: boolean
  solution?: string
  solvedAt?: string
}

export interface ResolvedItem {
  id: string
  type: 'foreshadowing' | 'mystery'
  description: string
  payoff?: string
  solution?: string
}

export interface ForeshadowData {
  foreshadowingElements: ForeshadowElement[]
  activeMysteries: Mystery[]
  resolvedItems: ResolvedItem[]
}

const FORESHADOW_DATA_DIR = path.join(dataRoot, 'foreshadow')
const STORAGE_FILE = path.join(FORESHADOW_DATA_DIR, 'storage.json')

function ensureDataDir(): void {
  if (!fs.existsSync(FORESHADOW_DATA_DIR)) {
    fs.mkdirSync(FORESHADOW_DATA_DIR, { recursive: true })
  }
}

function readForeshadowData(): ForeshadowData {
  ensureDataDir()
  try {
    const raw = fs.readFileSync(STORAGE_FILE, 'utf-8')
    return JSON.parse(raw) as ForeshadowData
  } catch {
    return { foreshadowingElements: [], activeMysteries: [], resolvedItems: [] }
  }
}

function writeForeshadowData(data: ForeshadowData): void {
  ensureDataDir()
  if (data.foreshadowingElements.length > 30) data.foreshadowingElements = data.foreshadowingElements.slice(-30)
  if (data.activeMysteries.length > 30) data.activeMysteries = data.activeMysteries.slice(-30)
  if (data.resolvedItems.length > 30) data.resolvedItems = data.resolvedItems.slice(-30)
  writeJson(STORAGE_FILE, data)
}

const plantForeshadow: ToolDef = {
  name: 'plant_foreshadow',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Plant a foreshadowing element (clue, red herring, Chekhov gun, prophecy, symbol, or callback setup).',
  params: {
    type: 'object',
    properties: {
      type: { type: 'string', description: 'Type of foreshadowing', enum: Object.keys(FORESHADOW_TYPES) },
      description: { type: 'string', description: 'What is being foreshadowed' },
      context: { type: 'string', description: 'Optional context' },
      linkedMystery: { type: 'string', description: 'Optional mystery ID' },
    },
    required: ['type', 'description'],
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return 'Weaver Care paused.'
    const data = readForeshadowData()
    const elementId = `fore_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
    const newElement: ForeshadowElement = {
      id: elementId, type: args.type as ForeshadowType, description: String(args.description),
      context: args.context ? String(args.context) : undefined,
      linkedMystery: args.linkedMystery ? String(args.linkedMystery) : undefined,
      plantedAt: new Date().toISOString(), status: 'planted', payoffs: []
    }
    data.foreshadowingElements.push(newElement)
    writeForeshadowData(data)
    return JSON.stringify({ success: true, id: elementId, type: newElement.type, description: newElement.description, status: newElement.status }, null, 2)
  }
}

const payoffForeshadow: ToolDef = {
  name: 'payoff_foreshadow',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Mark a previously planted foreshadowing element as paid off.',
  params: {
    type: 'object',
    properties: {
      foreshadowId: { type: 'string', description: 'The ID of the foreshadowing element' },
      description: { type: 'string', description: 'How was this foreshadowing paid off?' }
    },
    required: ['foreshadowId', 'description']
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return 'Weaver Care paused.'
    const data = readForeshadowData()
    const elementIndex = data.foreshadowingElements.findIndex(e => e.id === String(args.foreshadowId))
    if (elementIndex === -1) throw new Error(`Foreshadowing element ${args.foreshadowId} not found.`)
    const element = data.foreshadowingElements[elementIndex]
    const payoff = { description: String(args.description), timestamp: new Date().toISOString() }
    element.payoffs.push(payoff)
    element.status = element.type === 'red_herring' ? 'revealed' : 'paid_off'
    const resolvedItem: ResolvedItem = { id: element.id, type: 'foreshadowing', description: element.description, payoff: args.description as string }
    data.foreshadowingElements.splice(elementIndex, 1)
    data.resolvedItems.push(resolvedItem)
    writeForeshadowData(data)
    return JSON.stringify({ success: true, elementId: element.id, status: element.status, payoff: payoff.description }, null, 2)
  }
}

const createMystery: ToolDef = {
  name: 'create_mystery',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Create a new mystery (simple, moderate, complex, or epic).',
  params: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Mystery title' },
      description: { type: 'string', description: 'What is the mystery?' },
      complexity: { type: 'string', description: 'Complexity level', enum: Object.keys(MYSTERY_COMPLEXITY) }
    },
    required: ['title', 'description', 'complexity']
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return 'Weaver Care paused.'
    const data = readForeshadowData()
    const mysteryId = `mys_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
    const newMystery: Mystery = {
      id: mysteryId, title: String(args.title), description: String(args.description),
      complexity: args.complexity as MysteryComplexity, createdAt: new Date().toISOString(),
      status: 'active', cluesFound: [], suspects: [], theories: []
    }
    data.activeMysteries.push(newMystery)
    writeForeshadowData(data)
    return JSON.stringify({
      success: true, id: mysteryId, title: newMystery.title, complexity: newMystery.complexity,
      cluesNeeded: MYSTERY_COMPLEXITY[newMystery.complexity].cluesNeeded
    }, null, 2)
  }
}

const addClueToMystery: ToolDef = {
  name: 'add_clue_to_mystery',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Add a clue to an active mystery.',
  params: {
    type: 'object',
    properties: {
      mysteryId: { type: 'string', description: 'The ID of the mystery' },
      description: { type: 'string', description: 'What clue was discovered?' }
    },
    required: ['mysteryId', 'description']
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return 'Weaver Care paused.'
    const data = readForeshadowData()
    const mysteryIndex = data.activeMysteries.findIndex(m => m.id === String(args.mysteryId))
    if (mysteryIndex === -1) throw new Error(`Mystery ${args.mysteryId} not found.`)
    const mystery = data.activeMysteries[mysteryIndex]
    const newClue = { id: `clue_${Date.now()}`, description: String(args.description), foundAt: new Date().toISOString() }
    mystery.cluesFound.push(newClue)
    const complexity = MYSTERY_COMPLEXITY[mystery.complexity]
    if (mystery.cluesFound.length >= complexity.cluesNeeded) mystery.canBeSolved = true
    writeForeshadowData(data)
    return JSON.stringify({
      success: true, mysteryId: mystery.id, clueId: newClue.id, cluesFound: mystery.cluesFound.length,
      cluesNeeded: complexity.cluesNeeded, canBeSolved: mystery.canBeSolved
    }, null, 2)
  }
}

const solveMystery: ToolDef = {
  name: 'solve_mystery',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Solve an active mystery that has enough clues.',
  params: {
    type: 'object',
    properties: {
      mysteryId: { type: 'string', description: 'The ID of the mystery to solve' },
      solution: { type: 'string', description: 'What is the solution?' }
    },
    required: ['mysteryId', 'solution']
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return 'Weaver Care paused.'
    const data = readForeshadowData()
    const mysteryIndex = data.activeMysteries.findIndex(m => m.id === String(args.mysteryId))
    if (mysteryIndex === -1) throw new Error(`Mystery ${args.mysteryId} not found.`)
    const mystery = data.activeMysteries[mysteryIndex]
    mystery.status = 'solved'
    mystery.solution = String(args.solution)
    mystery.solvedAt = new Date().toISOString()
    const resolvedItem: ResolvedItem = { id: mystery.id, type: 'mystery', description: mystery.title, solution: args.solution as string }
    data.activeMysteries.splice(mysteryIndex, 1)
    data.resolvedItems.push(resolvedItem)
    writeForeshadowData(data)
    return JSON.stringify({ success: true, mysteryId: mystery.id, title: mystery.title, solution: mystery.solution, status: mystery.status }, null, 2)
  }
}

const getPlantedForeshadowing: ToolDef = {
  name: 'get_planted_foreshadowing',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Get all planted foreshadowing elements.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return '[]'
    const data = readForeshadowData()
    const planted = data.foreshadowingElements.filter(e => e.status === 'planted')
    return JSON.stringify(planted.map(e => ({
      id: e.id, type: e.type, label: FORESHADOW_TYPES[e.type]?.label, description: e.description,
      context: e.context, linkedMystery: e.linkedMystery, plantedAt: e.plantedAt, payoffs: e.payoffs
    })), null, 2)
  }
}

const getActiveMysteries: ToolDef = {
  name: 'get_active_mysteries',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Get all active mysteries with clue progress.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return '[]'
    const data = readForeshadowData()
    const active = data.activeMysteries.filter(m => m.status === 'active')
    return JSON.stringify(active.map(m => ({
      id: m.id, title: m.title, complexity: m.complexity, cluesFound: m.cluesFound.length,
      cluesNeeded: MYSTERY_COMPLEXITY[m.complexity].cluesNeeded, canBeSolved: m.canBeSolved,
      cluesFoundList: m.cluesFound.map(c => c.description).slice(-3)
    })), null, 2)
  }
}

const getResolvedItems: ToolDef = {
  name: 'get_resolved_items',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Get all resolved foreshadowing elements and solved mysteries.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return '[]'
    const data = readForeshadowData()
    return JSON.stringify(data.resolvedItems.map(r => ({
      id: r.id, type: r.type, description: r.description, payoff: r.payoff, solution: r.solution
    })), null, 2)
  }
}

const detectCallback: ToolDef = {
  name: 'detect_callback',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Check if a message contains keywords that might pay off planted foreshadowing elements.',
  params: {
    type: 'object',
    properties: {
      message: { type: 'string', description: 'The message text to check' },
      threshold: { type: 'number', description: 'Minimum hit ratio', minimum: 0, maximum: 1, default: 0.3 }
    },
    required: ['message']
  },
  execute: async (args, ctx) => {
    if (isPaused(ctx.sessionId)) return '[]'
    const data = readForeshadowData()
    const planted = data.foreshadowingElements.filter(e => e.status === 'planted')
    if (planted.length === 0) return JSON.stringify([], null, 2)
    const message = String(args.message).toLowerCase()
    const threshold = Number(args.threshold) ?? 0.3
    const matches: { element: ForeshadowElement; hitCount: number; hitRatio: number; keywords: string[] }[] = []
    for (const element of planted) {
      const keywords = (element.description || '').toLowerCase().split(/\s+/).filter(w => w.length >= 4).map(w => w.replace(/[^a-z]/g, '')).filter(Boolean)
      if (keywords.length === 0) continue
      const hitCount = keywords.filter(kw => message.includes(kw)).length
      const hitRatio = hitCount / keywords.length
      if (hitRatio >= threshold || hitCount >= 2) {
        matches.push({ element, hitCount, hitRatio, keywords: keywords.filter(kw => message.includes(kw)) })
      }
    }
    return JSON.stringify(matches.map(m => ({
      elementId: m.element.id, elementDescription: m.element.description, hitCount: m.hitCount,
      hitRatio: m.hitRatio, keywords: m.keywords
    })), null, 2)
  }
}

const getUnresolvedThreads: ToolDef = {
  name: 'get_unresolved_threads',
  group: 'foreshadow',
  needsWorkspace: false,
  description: 'Get a summary of all unresolved foreshadowing threads and mysteries.',
  params: { type: 'object', properties: {} },
  execute: async (_args, ctx) => {
    if (isPaused(ctx.sessionId)) return '[]'
    const data = readForeshadowData()
    const planted = data.foreshadowingElements.filter(e => e.status === 'planted')
    const activeMysteries = data.activeMysteries.filter(m => m.status === 'active')
    const unresolved: { type: 'foreshadowing' | 'mystery'; id: string; description: string; cluesFound?: number; cluesNeeded?: number }[] = []
    for (const f of planted) unresolved.push({ type: 'foreshadowing', id: f.id, description: f.description })
    for (const m of activeMysteries) unresolved.push({ type: 'mystery', id: m.id, description: m.title, cluesFound: m.cluesFound.length, cluesNeeded: MYSTERY_COMPLEXITY[m.complexity].cluesNeeded })
    return JSON.stringify({ totalUnresolved: unresolved.length, foreshadowingCount: planted.length, mysteryCount: activeMysteries.length, unresolved }, null, 2)
  }
}

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: { add(tool: ToolDef): void }): void {
      tools.add(plantForeshadow)
      tools.add(payoffForeshadow)
      tools.add(createMystery)
      tools.add(addClueToMystery)
      tools.add(solveMystery)
      tools.add(getPlantedForeshadowing)
      tools.add(getActiveMysteries)
      tools.add(getResolvedItems)
      tools.add(detectCallback)
      tools.add(getUnresolvedThreads)
    }
  }

export default factory
