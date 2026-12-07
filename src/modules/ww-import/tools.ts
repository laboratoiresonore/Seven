import path from 'node:path'
import type { ToolDef } from '../../engine/tools/types'
import { readBytes, readJson, writeJson } from '../../engine/util/fs'
import { dataRoot } from '../../engine/util/paths'
import { isPaused } from '../../engine/safety/weaverCare'
import { parseCharacterFile, parseLorebook, parseScenario, scenarioFromTemplate, SCENARIO_TEMPLATES } from './ww-import-impl'
import type { ParseResult } from './ww-import-impl'

const STORE_DIR = path.join(dataRoot, 'ww-import')
const PAUSED = 'Weaver Care paused.'
type Bucket = 'characters' | 'scenarios' | 'lorebooks'
interface Index { items: { id: string; label: string }[] }

function indexFile(b: Bucket): string { return path.join(STORE_DIR, `${b}.json`) }
function itemFile(b: Bucket, id: string): string { return path.join(STORE_DIR, b, `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`) }

function store(b: Bucket, id: string, label: string, value: unknown): boolean {
  const idx = readJson<Index>(indexFile(b), { items: [] })
  const dup = idx.items.some((i) => i.id === id)
  if (!dup) { idx.items.push({ id, label }); writeJson(indexFile(b), idx) }
  writeJson(itemFile(b, id), value)
  return !dup
}

function readFileJson(p: string): unknown {
  return JSON.parse(readBytes(p).toString('utf8')) as unknown
}

function fail(e: string): string { return JSON.stringify({ error: e }) }
function done<T extends { id: string }>(b: Bucket, r: ParseResult<T>, label: (v: T) => string): string {
  if (!r.ok) return fail(r.error)
  const created = store(b, r.value.id, label(r.value), r.value)
  return JSON.stringify({ success: true, id: r.value.id, label: label(r.value), duplicate: !created })
}

const pathParam = { type: 'object' as const, properties: { path: { type: 'string' as const, description: 'Absolute path of the file to be imported' } }, required: ['path'] }

function mk(name: string, description: string, params: ToolDef['params'], run: (a: Record<string, unknown>) => string): ToolDef {
  return {
    name, group: 'ww-import', needsWorkspace: false, description, params,
    execute: async (args, ctx) => (isPaused(ctx.sessionId) ? PAUSED : run(args)),
  }
}
function pathArg(a: Record<string, unknown>): string | null {
  return typeof a.path === 'string' && a.path ? a.path : null
}

function list(b: Bucket): string {
  return JSON.stringify(readJson<Index>(indexFile(b), { items: [] }).items)
}

export const wwImportTools: ToolDef[] = [
  mk('import_character', 'Import a SillyTavern/WhimWeaver character card (PNG, or JSON v1/v2/v3). An embedded lorebook is imported too.', pathParam, (a) => {
    const p = pathArg(a); if (!p) return fail('path is required')
    let bytes: Buffer
    try { bytes = readBytes(p) } catch { return fail('cannot read file') }
    const r = parseCharacterFile(bytes)
    if (r.ok && r.value.lorebook) store('lorebooks', r.value.lorebook.id, r.value.lorebook.name, r.value.lorebook)
    return done('characters', r, (c) => c.name)
  }),
  mk('import_scenario', 'Import a scenario JSON file.', pathParam, (a) => {
    const p = pathArg(a); if (!p) return fail('path is required')
    try { return done('scenarios', parseScenario(readFileJson(p)), (x) => x.title) } catch { return fail('cannot read or parse file') }
  }),
  mk('import_lorebook', 'Import a lorebook / world-info JSON file.', pathParam, (a) => {
    const p = pathArg(a); if (!p) return fail('path is required')
    try { return done('lorebooks', parseLorebook(readFileJson(p)), (x) => x.name) } catch { return fail('cannot read or parse file') }
  }),
  mk('list_imported_characters', 'List imported characters (id and name).', { type: 'object', properties: {} }, () => list('characters')),
  mk('list_imported_scenarios', 'List imported scenarios (id and title).', { type: 'object', properties: {} }, () => list('scenarios')),
  mk('list_imported_lorebooks', 'List imported lorebooks (id and name).', { type: 'object', properties: {} }, () => list('lorebooks')),
  mk('get_scenario_templates', 'List the built-in scenario templates.', { type: 'object', properties: {} }, () =>
    JSON.stringify(Object.entries(SCENARIO_TEMPLATES).map(([id, t]) => ({ id, title: t.title, description: t.description })))),
  mk('create_scenario_from_template', 'Create a scenario from a built-in template.', {
    type: 'object',
    properties: {
      template: { type: 'string', description: `One of: ${Object.keys(SCENARIO_TEMPLATES).join(', ')}` },
      title: { type: 'string', description: 'Optional custom title' },
      characters: { type: 'string', description: 'Optional comma-separated character ids' },
    },
    required: ['template'],
  }, (a) => {
    const t = typeof a.template === 'string' ? a.template : ''
    const title = typeof a.title === 'string' && a.title ? a.title : null
    const chars = typeof a.characters === 'string' ? a.characters.split(',').map((c) => c.trim()).filter(Boolean) : []
    return done('scenarios', scenarioFromTemplate(t, title, chars), (x) => x.title)
  }),
]
