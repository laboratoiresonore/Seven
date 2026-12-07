/** Pure import/export logic for SillyTavern / WhimWeaver cards, scenarios and lorebooks. No I/O, no network. */
import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'

export interface ImportedLoreEntry { name: string; keys: string[]; content: string; category: string; constant: boolean; enabled: boolean }
export interface ImportedLorebook { id: string; name: string; entries: ImportedLoreEntry[] }
export interface ImportedCharacter {
  id: string; name: string; description: string; personality: string; scenario: string
  firstMessage: string; tags: string[]; spec: 'v1' | 'v2' | 'v3'; lorebook: ImportedLorebook | null
}
export interface ImportedScenario {
  id: string; title: string; description: string; characters: string[]; settings: Record<string, string>
}
export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const MAX_FIELD = 20000
const MAX_ENTRIES = 2000

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
function s(v: unknown, max = MAX_FIELD): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}
function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 200)).slice(0, 200) : []
}
function hash(parts: string[]): string {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 10)
}
function slug(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'item'
}

// ---------- lorebook ----------

export function parseLorebook(raw: unknown, fallbackName = 'Lorebook'): ParseResult<ImportedLorebook> {
  if (!isObj(raw)) return { ok: false, error: 'lorebook must be an object' }
  const rawEntries = raw.entries
  let list: unknown[]
  if (Array.isArray(rawEntries)) list = rawEntries
  else if (isObj(rawEntries)) list = Object.values(rawEntries) // SillyTavern world-info: keyed by uid
  else return { ok: false, error: 'lorebook has no entries' }
  if (list.length > MAX_ENTRIES) return { ok: false, error: 'lorebook has too many entries' }
  const entries: ImportedLoreEntry[] = []
  for (const e of list) {
    if (!isObj(e)) return { ok: false, error: 'lorebook entry must be an object' }
    const content = s(e.content)
    if (!content) continue
    const keys = strList(e.keys ?? e.key)
    const name = s(e.name ?? e.comment, 200) || keys[0] || 'entry'
    entries.push({
      name, keys, content,
      category: s(e.category, 100),
      constant: e.constant === true,
      enabled: e.enabled === false || e.disable === true ? false : true,
    })
  }
  const name = s(raw.name, 200) || fallbackName
  return { ok: true, value: { id: `lb_${slug(name)}_${hash([name, ...entries.map((x) => x.name + x.content)])}`, name, entries } }
}

/** SillyTavern character_book shape. */
export function exportLorebook(lb: ImportedLorebook): Record<string, unknown> {
  return {
    name: lb.name,
    entries: lb.entries.map((e, i) => ({
      id: i, keys: e.keys, content: e.content, comment: e.name, enabled: e.enabled,
      constant: e.constant, extensions: {}, ...(e.category ? { category: e.category } : {}),
    })),
  }
}

// ---------- character ----------

export function parseCharacter(raw: unknown): ParseResult<ImportedCharacter> {
  if (!isObj(raw)) return { ok: false, error: 'card must be an object' }
  let spec: ImportedCharacter['spec'] = 'v1'
  let d: Record<string, unknown> = raw
  const specStr = s(raw.spec, 40)
  if (specStr === 'chara_card_v2' || specStr === 'chara_card_v3') {
    if (!isObj(raw.data)) return { ok: false, error: 'card data block missing' }
    d = raw.data
    spec = specStr === 'chara_card_v3' ? 'v3' : 'v2'
  } else if (raw.version === 'v2' || raw.version === 'v3') {
    spec = raw.version
  }
  const name = s(d.name, 200).trim()
  if (!name) return { ok: false, error: 'card has no name' }
  let lorebook: ImportedLorebook | null = null
  if (isObj(d.character_book)) {
    const lb = parseLorebook(d.character_book, `${name} lore`)
    if (!lb.ok) return { ok: false, error: lb.error }
    lorebook = lb.value
  }
  const description = s(d.description)
  const personality = s(d.personality)
  const scenario = s(d.scenario)
  const firstMessage = s(d.first_mes ?? d.firstMessage)
  return {
    ok: true,
    value: {
      id: `char_${slug(name)}_${hash([name, description, personality, scenario, firstMessage])}`,
      name, description, personality, scenario, firstMessage, tags: strList(d.tags), spec, lorebook,
    },
  }
}

export function exportCharacter(c: ImportedCharacter, spec: 'v2' | 'v3' = 'v3'): Record<string, unknown> {
  return {
    spec: spec === 'v3' ? 'chara_card_v3' : 'chara_card_v2',
    spec_version: spec === 'v3' ? '3.0' : '2.0',
    data: {
      name: c.name, description: c.description, personality: c.personality, scenario: c.scenario,
      first_mes: c.firstMessage, mes_example: '', creator_notes: '', system_prompt: '',
      post_history_instructions: '', alternate_greetings: [], tags: c.tags, creator: '',
      character_version: '1', extensions: {},
      ...(c.lorebook ? { character_book: exportLorebook(c.lorebook) } : {}),
    },
  }
}

// ---------- scenario ----------

export function parseScenario(raw: unknown): ParseResult<ImportedScenario> {
  if (!isObj(raw)) return { ok: false, error: 'scenario must be an object' }
  const title = s(raw.title ?? raw.name, 200).trim()
  if (!title) return { ok: false, error: 'scenario has no title' }
  const settings: Record<string, string> = {}
  if (isObj(raw.settings)) {
    for (const [k, v] of Object.entries(raw.settings).slice(0, 50)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') settings[k.slice(0, 60)] = String(v).slice(0, 500)
    }
  }
  const description = s(raw.description)
  const characters = strList(raw.characters)
  const given = s(raw.id, 80)
  return {
    ok: true,
    value: {
      id: `scen_${slug(given || title)}_${hash([title, description, characters.join(','), JSON.stringify(settings)])}`,
      title, description, characters, settings,
    },
  }
}

export function exportScenario(sc: ImportedScenario): Record<string, unknown> {
  return { id: sc.id, title: sc.title, description: sc.description, characters: sc.characters, settings: sc.settings }
}

export const SCENARIO_TEMPLATES: Record<string, { title: string; description: string; settings: Record<string, string> }> = {
  summer_fest: { title: 'Summer Festival', description: 'A lively summer festival with music, food, and unexpected events.', settings: { location: 'Town Square', time: 'Summer afternoon' } },
  winter_escape: { title: 'Winter Escape', description: 'A cozy winter retreat turned mysterious when a blizzard traps the guests.', settings: { location: 'Mountain Cabin', time: 'Winter evening' } },
  cyberpunk_heist: { title: 'Cyberpunk Heist', description: 'A high-tech corporate heist in a neon-lit city.', settings: { location: 'Corporate HQ', time: 'Night' } },
  medieval_mystery: { title: 'Medieval Mystery', description: 'A murder in a castle during a royal banquet.', settings: { location: 'Castle Hall', time: 'Medieval era' } },
  space_opera: { title: 'Space Opera', description: 'Interstellar politics and conspiracy aboard a luxury liner.', settings: { location: 'Starship Bridge', time: 'Future' } },
  horror_mystery: { title: 'Horror Mystery', description: 'A creepy isolated manor where something is watching.', settings: { location: 'Isolated Manor', time: 'Midnight' } },
}

export function scenarioFromTemplate(template: string, title: string | null, characters: string[]): ParseResult<ImportedScenario> {
  const t = SCENARIO_TEMPLATES[template]
  if (!t) return { ok: false, error: `Unknown template. Available: ${Object.keys(SCENARIO_TEMPLATES).join(', ')}` }
  return parseScenario({ title: title || t.title, description: t.description, characters, settings: t.settings })
}

// ---------- PNG cards ----------

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 }
  return t
})()
function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}

/** Read the embedded card JSON from a PNG's tEXt chunk ('ccv3' preferred over 'chara'). */
export function extractCardFromPng(png: Buffer): ParseResult<unknown> {
  if (png.length < 8 || !png.subarray(0, 8).equals(PNG_SIG)) return { ok: false, error: 'not a PNG file' }
  let pos = 8
  const found: Record<string, string> = {}
  while (pos + 12 <= png.length) {
    const len = png.readUInt32BE(pos)
    const type = png.toString('latin1', pos + 4, pos + 8)
    if (pos + 12 + len > png.length) return { ok: false, error: 'truncated PNG' }
    if (type === 'tEXt') {
      const body = png.subarray(pos + 8, pos + 8 + len)
      const z = body.indexOf(0)
      if (z > 0) found[body.toString('latin1', 0, z)] = body.toString('latin1', z + 1)
    }
    if (type === 'IEND') break
    pos += 12 + len
  }
  const payload = found['ccv3'] ?? found['chara']
  if (!payload) return { ok: false, error: 'PNG has no character card data' }
  try {
    return { ok: true, value: JSON.parse(Buffer.from(payload, 'base64').toString('utf8')) as unknown }
  } catch {
    return { ok: false, error: 'PNG card data is not valid JSON' }
  }
}

/** Build a minimal 1x1 PNG carrying the card (v3 -> 'ccv3', v2 -> 'chara'). */
export function embedCardInPng(card: Record<string, unknown>): Buffer {
  const keyword = card.spec === 'chara_card_v3' ? 'ccv3' : 'chara'
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2
  const idat = deflateSync(Buffer.from([0, 0, 0, 0])) // 1x1 black pixel
  const text = Buffer.concat([Buffer.from(keyword, 'latin1'), Buffer.from([0]), Buffer.from(Buffer.from(JSON.stringify(card), 'utf8').toString('base64'), 'latin1')])
  return Buffer.concat([PNG_SIG, chunk('IHDR', ihdr), chunk('tEXt', text), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))])
}

export function parseCharacterFile(bytes: Buffer): ParseResult<ImportedCharacter> {
  const isPng = bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIG)
  let raw: unknown
  if (isPng) {
    const r = extractCardFromPng(bytes)
    if (!r.ok) return r
    raw = r.value
  } else {
    try { raw = JSON.parse(bytes.toString('utf8')) as unknown } catch { return { ok: false, error: 'file is not valid JSON' } }
  }
  return parseCharacter(raw)
}
