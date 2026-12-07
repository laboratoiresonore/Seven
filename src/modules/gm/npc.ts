/**
 * Deterministic seeded quick-NPC generator for the Seven `gm` module.
 *
 * - Zero LLM calls, zero network calls.
 * - Uses Seven's `@shared/random` (`drawn`) to create a replayable seed when none is provided.
 * - Uses a pure deterministic PRNG (FNV-1a 32-bit hash -> Mulberry32) so identical seeds
 *   always reproduce the exact same NPC, traits, hooks, and stat block.
 */

import { drawn } from '@shared/random'
import { sanitizeLabel } from './graph'

export const NPC_GENRES = ['fantasy', 'scifi', 'noir', 'modern'] as const
export type NpcGenre = (typeof NPC_GENRES)[number]

export const NPC_ROLES = [
  'merchant',
  'guard',
  'scholar',
  'rogue',
  'noble',
  'mystic',
  'artisan',
  'wanderer'
] as const
export type NpcRole = (typeof NPC_ROLES)[number]

export const NPC_DISPOSITIONS = [
  'friendly',
  'neutral',
  'wary',
  'guarded',
  'opportunistic',
  'hostile'
] as const
export type NpcDisposition = (typeof NPC_DISPOSITIONS)[number]

export interface QuickNpcStats {
  str: number
  dex: number
  con: number
  int: number
  wis: number
  cha: number
  hp: number
  ac: number
}

export interface QuickNpc {
  id: string
  seed: string
  name: string
  genre: NpcGenre
  role: string
  archetype: string
  disposition: NpcDisposition
  traits: [string, string]
  quirk: string
  motivation: string
  secret: string
  hook: string
  stats?: QuickNpcStats
}

export interface NpcQuickOptions {
  seed?: string | number
  role?: string
  genre?: NpcGenre
  includeStats?: boolean
}

const SEED_WORDS = [
  'amber', 'ash', 'brass', 'cinder', 'cobalt', 'copper', 'dusk', 'ember',
  'flint', 'frost', 'gale', 'glass', 'iron', 'jade', 'lantern', 'mist',
  'moss', 'obsidian', 'onyx', 'quartz', 'raven', 'reed', 'rust', 'salt',
  'slate', 'smoke', 'spark', 'thorn', 'tide', 'timber', 'velvet', 'wick'
] as const

const NAMES_BY_GENRE: Record<NpcGenre, { first: readonly string[]; last: readonly string[] }> = {
  fantasy: {
    first: ['Alden', 'Bram', 'Caelia', 'Dorian', 'Elara', 'Fenwick', 'Garrick', 'Isolde', 'Jorah', 'Kestrel', 'Lyra', 'Maren', 'Nolan', 'Orla', 'Rowan', 'Sera', 'Tamsin', 'Vesper'],
    last: ['Ashford', 'Blackwood', 'Briar', 'Cinderfell', 'Duskwell', 'Flintlock', 'Greymane', 'Hawthorne', 'Ironwood', 'Larkspur', 'Mirebrook', 'Oakhaven', 'Rook', 'Silverthorn', 'Thornby', 'Vale']
  },
  scifi: {
    first: ['Aris', 'Bex', 'Cassian', 'Dax', 'Eris', 'Frey', 'Gideon', 'Hana', 'Ilya', 'Juno', 'Kael', 'Lin', 'Miro', 'Nyx', 'Orin', 'Pax', 'Soren', 'Vega'],
    last: ['Chen-4', 'Draper', 'Kovacs', 'Mercer', 'Navarro', 'Okafor', 'Pryce', 'Quill', 'Reyes', 'Sato', 'Solis', 'Tarkin', 'Vance', 'Volkov', 'Wren', 'Yuen']
  },
  noir: {
    first: ['Arthur', 'Beatrice', 'Chester', 'Delia', 'Eddie', 'Faye', 'Gordon', 'Helen', 'Irving', 'Lorraine', 'Mack', 'Nora', 'Otto', 'Pearl', 'Ray', 'Sylvia', 'Vic', 'Wanda'],
    last: ['Barker', 'Callahan', 'Decker', 'Ellis', 'Foley', 'Graves', 'Harlow', 'Keller', 'Lombardi', 'Malone', 'Moretti', 'Novak', 'Quinn', 'Sloan', 'Vargas', 'Walsh']
  },
  modern: {
    first: ['Alex', 'Brianna', 'Carlos', 'Devon', 'Elena', 'Farah', 'Grant', 'Hannah', 'Ian', 'Jasmine', 'Kenji', 'Maya', 'Noah', 'Priya', 'Sam', 'Tessa', 'Yusuf', 'Zoe'],
    last: ['Alvarez', 'Bennett', 'Cho', 'Dubois', 'Foster', 'Garcia', 'Hassan', 'Kim', 'Larsen', 'Morales', 'Nguyen', 'Osei', 'Patel', 'Rivera', 'Singh', 'Wright']
  }
}

const ARCHETYPES_BY_ROLE: Record<NpcRole, readonly string[]> = {
  merchant: ['Caravan Broker', 'Relic Peddler', 'Quartermaster', 'Debt Collector'],
  guard: ['Gate Sentinel', 'Retired Sergeant', 'Night Watchman', 'Bodyguard'],
  scholar: ['Archivist', 'Field Cartographer', 'Disgraced Lecturer', 'Cipher Analyst'],
  rogue: ['Fence', 'Locksmith', 'Informant', 'Smuggler'],
  noble: ['Disinherited Heir', 'Envoy', 'Patron of Curiosities', 'Magistrate'],
  mystic: ['Soothsayer', 'Hedge Alchemist', 'Lantern Keeper', 'Relic Seer'],
  artisan: ['Clockmaker', 'Blacksmith', 'Apothecary', 'Bookbinder'],
  wanderer: ['Scout', 'Courier', 'Exiled Tracker', 'Ferryman']
}

const TRAITS = [
  'observant', 'impatient', 'soft-spoken', 'cynical', 'generous', 'meticulous',
  'boastful', 'pragmatic', 'superstitious', 'stoic', 'witty', 'restless',
  'loyal', 'secretive', 'curious', 'stubborn', 'diplomatic', 'blunt'
] as const

const QUIRKS = [
  'taps a tarnished coin while thinking',
  'speaks in clipped trade shorthand',
  'keeps a ledger of minor favors',
  'never sits with their back to an exit',
  'hums an unfinished tune under stress',
  'polishes spectacles or a charm mid-sentence',
  'remembers faces but invents nicknames',
  'checks the weather or exits before answering',
  'speaks softly when delivering bad news',
  'collects pressed leaves, tokens, or transit stubs'
] as const

const MOTIVATIONS = [
  'settle an old debt before winter',
  'protect a vulnerable dependent from local rivals',
  'recover a missing heirloom or ledger',
  'earn enough leverage to leave town cleanly',
  'uncover who sabotaged their last venture',
  'preserve a fragile truce between rival factions',
  'prove their reputation after a public failure',
  'acquire rare materials for an unfinished project'
] as const

const SECRETS = [
  'quietly passes coded messages to a rival faction',
  'witnessed a key crime and hid the only proof',
  'operates under a borrowed name and forged papers',
  'owes a dangerous favor to a local power broker',
  'knows a hidden route into a restricted district',
  'accidentally triggered the problem currently troubling the area',
  'keeps a sealed letter they were paid never to open',
  'is searching for someone the party will soon meet'
] as const

const HOOKS = [
  'offers a map fragment in exchange for safe escort',
  'needs a discreet courier before dusk',
  'warns that an expected shipment never arrived',
  'asks for help verifying a suspicious rumor',
  'wants someone neutral to broker a tense meeting',
  'lost an important token near a hazardous landmark',
  'overheard a threat targeting a mutual acquaintance',
  'has a locked strongbox and needs the right keyholder'
] as const

const ROLE_STAT_BONUS: Record<NpcRole, Partial<Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>>> = {
  merchant: { cha: 2, int: 1 },
  guard: { str: 2, con: 2 },
  scholar: { int: 3, wis: 1 },
  rogue: { dex: 3, cha: 1 },
  noble: { cha: 3, wis: 1 },
  mystic: { wis: 3, int: 1 },
  artisan: { con: 1, int: 2, dex: 1 },
  wanderer: { dex: 2, wis: 2 }
}

/**
 * 32-bit FNV-1a hash — deterministic across all JS runtimes.
 */
export function hashSeed(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Pure Mulberry32 PRNG returning floats in [0, 1).
 */
export function createSeededRng(seed: string): () => number {
  let state = hashSeed(seed) || 0x6d2b79f5
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Create a replayable human-readable seed using Seven's `@shared/random` `drawn()`.
 */
export function generateSeed(): string {
  const [w1, w2] = drawn(SEED_WORDS, 2)
  const digits = drawn(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], 4).join('')
  return `${w1}-${w2}-${digits}`
}

function seededPick<T>(list: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * list.length)
  return list[Math.min(list.length - 1, Math.max(0, idx))]
}

function seededDraw<T>(list: readonly T[], count: number, rng: () => number): T[] {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, Math.max(0, count))
}

function roll3d6(rng: () => number): number {
  const d1 = 1 + Math.floor(rng() * 6)
  const d2 = 1 + Math.floor(rng() * 6)
  const d3 = 1 + Math.floor(rng() * 6)
  return d1 + d2 + d3
}

function clampStat(val: number): number {
  return Math.max(3, Math.min(20, val))
}

function normalizeGenre(raw: unknown): NpcGenre {
  return typeof raw === 'string' && (NPC_GENRES as readonly string[]).includes(raw.toLowerCase())
    ? (raw.toLowerCase() as NpcGenre)
    : 'fantasy'
}

/**
 * Generate a complete quick NPC deterministically from a seed (or draw a fresh seed
 * via Seven's `@shared/random` when none is supplied).
 */
export function generateQuickNpc(options: NpcQuickOptions = {}): QuickNpc {
  const seed =
    options.seed !== undefined && String(options.seed).trim()
      ? sanitizeLabel(String(options.seed), 48)
      : generateSeed()
  const genre = normalizeGenre(options.genre)
  const customRole = options.role ? sanitizeLabel(options.role, 32).toLowerCase() : ''

  // Pick default role from a separate stream so replaying with or without `role` reproduces the exact same NPC
  const roleRng = createSeededRng(`${seed}|role`)
  const matchedRole: NpcRole = (NPC_ROLES as readonly string[]).includes(customRole)
    ? (customRole as NpcRole)
    : seededPick(NPC_ROLES, roleRng)

  const displayRole = customRole || matchedRole
  const rng = createSeededRng(`${seed}|${genre}|${displayRole}`)
  const names = NAMES_BY_GENRE[genre]
  const name = `${seededPick(names.first, rng)} ${seededPick(names.last, rng)}`
  const archetype = seededPick(ARCHETYPES_BY_ROLE[matchedRole], rng)
  const disposition = seededPick(NPC_DISPOSITIONS, rng)
  const [t1, t2] = seededDraw(TRAITS, 2, rng)
  const quirk = seededPick(QUIRKS, rng)
  const motivation = seededPick(MOTIVATIONS, rng)
  const secret = seededPick(SECRETS, rng)
  const hook = seededPick(HOOKS, rng)

  const hashHex = hashSeed(`${seed}|${genre}|${displayRole}`).toString(16).padStart(8, '0')
  const npc: QuickNpc = {
    id: `npc_${hashHex}`,
    seed,
    name,
    genre,
    role: displayRole,
    archetype,
    disposition,
    traits: [t1, t2],
    quirk,
    motivation,
    secret,
    hook
  }

  if (options.includeStats !== false) {
    const bonus = ROLE_STAT_BONUS[matchedRole]
    const str = clampStat(roll3d6(rng) + (bonus.str ?? 0))
    const dex = clampStat(roll3d6(rng) + (bonus.dex ?? 0))
    const con = clampStat(roll3d6(rng) + (bonus.con ?? 0))
    const int = clampStat(roll3d6(rng) + (bonus.int ?? 0))
    const wis = clampStat(roll3d6(rng) + (bonus.wis ?? 0))
    const cha = clampStat(roll3d6(rng) + (bonus.cha ?? 0))
    const conMod = Math.floor((con - 10) / 2)
    const dexMod = Math.floor((dex - 10) / 2)
    const hp = Math.max(4, 10 + conMod * 2 + (matchedRole === 'guard' ? 8 : 0))
    const ac = Math.max(10, 10 + dexMod + (matchedRole === 'guard' ? 4 : matchedRole === 'rogue' ? 2 : 0))
    npc.stats = { str, dex, con, int, wis, cha, hp, ac }
  }

  return npc
}

/**
 * Format a QuickNpc into a compact markdown card (inspired by WhimWeaver dm-toolkit).
 */
export function formatNpcMarkdown(npc: QuickNpc): string {
  const lines = [
    `**${npc.name}** — ${npc.archetype} (${npc.role}, ${npc.genre}) [seed: \`${npc.seed}\`]`,
    `- **Disposition:** ${npc.disposition}`,
    `- **Traits:** ${npc.traits.join(', ')}`,
    `- **Quirk:** ${npc.quirk}`,
    `- **Motivation:** ${npc.motivation}`,
    `- **Secret:** ${npc.secret}`,
    `- **Hook:** ${npc.hook}`
  ]
  if (npc.stats) {
    const s = npc.stats
    lines.push(
      `- **Stats:** HP ${s.hp} | AC ${s.ac} | STR ${s.str} DEX ${s.dex} CON ${s.con} INT ${s.int} WIS ${s.wis} CHA ${s.cha}`
    )
  }
  return lines.join('\n')
}
