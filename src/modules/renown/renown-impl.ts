// Pure renown logic. No I/O, no network, no DOM. Labels/ids/scores only (no raw user text).
// Port of WhimWeaver legend-reputation (tiers, categories, titles) and deity-activity/divine-attunement
// (favour track, off by default). Faction ids are the ids used by src/engine/factions/store.ts
// (FactionStore.list/find); this module stores only the id slug, never faction descriptions.

export const RENOWN_TIERS = [
  { key: 'nobody', min: 0, label: 'Nobody' },
  { key: 'known', min: 100, label: 'Known' },
  { key: 'notable', min: 500, label: 'Notable' },
  { key: 'renowned', min: 1500, label: 'Renowned' },
  { key: 'legendary', min: 5000, label: 'Legendary' },
  { key: 'mythic', min: 15000, label: 'Mythic' },
] as const

export const CATEGORIES = ['honor', 'infamy', 'wisdom', 'charm', 'power', 'mystery'] as const

/** Standing bands for a per-scope score in [-100, 100]. */
export const STANDING_BANDS = [
  { min: -100, key: 'hated' },
  { min: -60, key: 'hostile' },
  { min: -20, key: 'wary' },
  { min: 20, key: 'neutral' },
  { min: 40, key: 'friendly' },
  { min: 70, key: 'honored' },
  { min: 90, key: 'revered' },
] as const

/** Favour bands in [-100, 100] for the optional deity track. */
export const FAVOUR_BANDS = [
  { min: -100, key: 'wrathful' },
  { min: -50, key: 'displeased' },
  { min: -10, key: 'indifferent' },
  { min: 10, key: 'pleased' },
  { min: 50, key: 'blessed' },
  { min: 85, key: 'exalted' },
] as const

export const MAX_SCOPES = 100
export const MAX_TITLES = 50
export const MAX_DEITIES = 20
export const MAX_LOG = 50
export const SCOPE_KINDS = ['faction', 'place'] as const
export type ScopeKind = typeof SCOPE_KINDS[number]

export interface ScopeRep { kind: ScopeKind; id: string; score: number; standing: string }
export interface Title { id: string; label: string; scope: string | null; earnedAt: number }
export interface Deity { id: string; favour: number; band: string }
export interface LogEntry { n: number; target: string; delta: number; why: string }
export interface RenownState {
  tick: number
  total: number
  categories: Record<string, number>
  scopes: ScopeRep[]
  titles: Title[]
  activeTitle: string | null
  deitiesEnabled: boolean
  deities: Deity[]
  log: LogEntry[]
}

export function emptyState(): RenownState {
  const categories: Record<string, number> = {}
  for (const c of CATEGORIES) categories[c] = 0
  return {
    tick: 0, total: 0, categories, scopes: [], titles: [], activeTitle: null,
    deitiesEnabled: false, deities: [], log: [],
  }
}

/** Reduce free-form text to a short slug label; never keeps sentences. */
export function sanitizeLabel(v: unknown, max = 32): string {
  const s = String(v ?? '').toLowerCase().replace(/[^a-z0-9_\- ]+/g, '').trim().replace(/\s+/g, '_')
  return s.slice(0, max)
}

export function clampInt(n: unknown, lo: number, hi: number, fallback = 0): number {
  const x = typeof n === 'number' ? n : Number(n)
  if (!Number.isFinite(x)) return fallback
  return Math.round(Math.min(hi, Math.max(lo, x)))
}

export function tierFor(total: number): { key: string; label: string; min: number } {
  let hit: typeof RENOWN_TIERS[number] = RENOWN_TIERS[0]
  for (const t of RENOWN_TIERS) if (total >= t.min) hit = t
  return hit
}

export function nextTier(total: number): { key: string; label: string; min: number; remaining: number } | null {
  const n = RENOWN_TIERS.find(t => t.min > total)
  return n ? { ...n, remaining: n.min - total } : null
}

export function bandFor<T extends { min: number; key: string }>(bands: readonly T[], score: number): string {
  let key = bands[0].key
  for (const b of bands) if (score >= b.min) key = b.key
  return key
}

function pushLog(s: RenownState, target: string, delta: number, why: string): void {
  s.log.push({ n: s.tick, target, delta, why })
  if (s.log.length > MAX_LOG) s.log = s.log.slice(-MAX_LOG)
}

export interface RenownResult { total: number; tier: string; tierUp: string | null; category: string; delta: number }

/** Add (or subtract) renown points in a category; reports tier change. */
export function addRenown(s: RenownState, categoryRaw: unknown, pointsRaw: unknown, whyRaw?: unknown): RenownResult | { error: string } {
  const category = sanitizeLabel(categoryRaw) || 'honor'
  if (!(CATEGORIES as readonly string[]).includes(category)) return { error: `category must be one of: ${CATEGORIES.join(', ')}` }
  const delta = clampInt(pointsRaw, -1000, 1000, 0)
  if (delta === 0) return { error: 'points must be a non-zero number' }
  const before = tierFor(s.total).key
  s.tick += 1
  s.categories[category] = Math.max(0, (s.categories[category] ?? 0) + delta)
  // Infamy raises renown (being known) just like honor; only the category differs.
  s.total = Math.max(0, s.total + delta)
  pushLog(s, `renown:${category}`, delta, sanitizeLabel(whyRaw, 24))
  const after = tierFor(s.total).key
  return { total: s.total, tier: after, tierUp: after !== before ? after : null, category, delta }
}

export function changeStanding(s: RenownState, kindRaw: unknown, idRaw: unknown, deltaRaw: unknown, whyRaw?: unknown): ScopeRep | { error: string } {
  const kind = sanitizeLabel(kindRaw) || 'faction'
  if (!(SCOPE_KINDS as readonly string[]).includes(kind)) return { error: 'kind must be faction or place' }
  const id = sanitizeLabel(idRaw)
  if (!id) return { error: 'id required' }
  const delta = clampInt(deltaRaw, -100, 100, 0)
  if (delta === 0) return { error: 'delta must be a non-zero number' }
  s.tick += 1
  let e = s.scopes.find(x => x.kind === kind && x.id === id)
  if (!e) {
    e = { kind: kind as ScopeKind, id, score: 0, standing: 'neutral' }
    s.scopes.push(e)
    if (s.scopes.length > MAX_SCOPES) s.scopes = s.scopes.slice(-MAX_SCOPES)
  }
  e.score = clampInt(e.score + delta, -100, 100)
  e.standing = bandFor(STANDING_BANDS, e.score)
  pushLog(s, `${kind}:${id}`, delta, sanitizeLabel(whyRaw, 24))
  return e
}

export function getStanding(s: RenownState, kindRaw: unknown, idRaw: unknown): ScopeRep | null {
  const kind = sanitizeLabel(kindRaw) || 'faction'
  const id = sanitizeLabel(idRaw)
  return s.scopes.find(x => x.kind === kind && x.id === id) ?? null
}

export function awardTitle(s: RenownState, labelRaw: unknown, scopeRaw?: unknown, activate = true): Title | { error: string } {
  const label = sanitizeLabel(labelRaw, 40)
  if (!label) return { error: 'title label required' }
  const scope = sanitizeLabel(scopeRaw) || null
  s.tick += 1
  let t = s.titles.find(x => x.id === label && x.scope === scope)
  if (!t) {
    t = { id: label, label, scope, earnedAt: s.tick }
    s.titles.push(t)
    if (s.titles.length > MAX_TITLES) s.titles = s.titles.slice(-MAX_TITLES)
  }
  if (activate) s.activeTitle = t.id
  return t
}

export function setActiveTitle(s: RenownState, idRaw: unknown): Title | { error: string } {
  const id = sanitizeLabel(idRaw, 40)
  const t = s.titles.find(x => x.id === id)
  if (!t) return { error: 'title not earned' }
  s.activeTitle = t.id
  return t
}

/** Suggest titles whose thresholds are crossed but not yet earned. */
export function suggestTitles(s: RenownState): string[] {
  const out: string[] = []
  const have = new Set(s.titles.map(t => t.id))
  const tier = tierFor(s.total)
  if (tier.key !== 'nobody' && !have.has(tier.key)) out.push(tier.key)
  for (const sc of s.scopes) {
    if (sc.score >= 90 && !have.has(`friend_of_${sc.id}`)) out.push(`friend_of_${sc.id}`)
    if (sc.score <= -90 && !have.has(`scourge_of_${sc.id}`)) out.push(`scourge_of_${sc.id}`)
  }
  return out
}

// ---- optional deity favour track (off by default; setting-dependent) ----

export function setDeitiesEnabled(s: RenownState, on: unknown): boolean {
  s.deitiesEnabled = on === true || on === 'true'
  return s.deitiesEnabled
}

export function changeFavour(s: RenownState, deityRaw: unknown, deltaRaw: unknown, whyRaw?: unknown): Deity | { error: string } {
  if (!s.deitiesEnabled) return { error: 'deity favour track is disabled for this setting' }
  const id = sanitizeLabel(deityRaw)
  if (!id) return { error: 'deity id required' }
  const delta = clampInt(deltaRaw, -100, 100, 0)
  if (delta === 0) return { error: 'delta must be a non-zero number' }
  s.tick += 1
  let d = s.deities.find(x => x.id === id)
  if (!d) {
    if (s.deities.length >= MAX_DEITIES) return { error: 'too many deities tracked' }
    d = { id, favour: 0, band: 'indifferent' }
    s.deities.push(d)
  }
  d.favour = clampInt(d.favour + delta, -100, 100)
  d.band = bandFor(FAVOUR_BANDS, d.favour)
  pushLog(s, `deity:${id}`, delta, sanitizeLabel(whyRaw, 24))
  return d
}

export function report(s: RenownState): Record<string, unknown> {
  const tier = tierFor(s.total)
  return {
    total: s.total,
    tier: tier.key,
    nextTier: nextTier(s.total),
    activeTitle: s.activeTitle,
    titles: s.titles.map(t => t.id),
    categories: s.categories,
    scopes: s.scopes.map(x => ({ kind: x.kind, id: x.id, score: x.score, standing: x.standing })),
    suggestedTitles: suggestTitles(s),
    ...(s.deitiesEnabled ? { deities: s.deities.map(d => ({ id: d.id, favour: d.favour, band: d.band })) } : {}),
  }
}

/** Short prompt-injection line for the narrator. */
export function promptInjection(s: RenownState): string {
  const tier = tierFor(s.total)
  const parts = [`[RENOWN tier=${tier.key}${s.activeTitle ? ` title=${s.activeTitle}` : ''}`]
  const notable = s.scopes.filter(x => Math.abs(x.score) >= 20).slice(0, 5)
  if (notable.length) parts.push(' standing: ' + notable.map(x => `${x.id}=${x.standing}`).join(', '))
  if (s.deitiesEnabled && s.deities.length) parts.push(' favour: ' + s.deities.slice(0, 3).map(d => `${d.id}=${d.band}`).join(', '))
  return parts.join(';') + ']'
}
