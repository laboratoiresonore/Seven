import fs from 'node:fs'
import path from 'node:path'
import { showName, stripRef, toId } from '@shared/ids'
import {
  cleanRelationships,
  type RelationStance,
  type RelationshipEntry
} from '@shared/relationships'
import {
  applyRelationshipRemove,
  applyRelationshipUpsert
} from '../../engine/relationships'
import { findSheet } from '../../engine/library/sheets'
import { campaignOf, holdsOf, saveHold } from '../../engine/library/holds'
import { bindingOrNull } from '../../engine/worlds/ops'
import { sessionWorld } from '../../engine/worlds/chatWorld'
import { ToolError } from '../../engine/tools/types'
import { readJson, writeJson } from '../../engine/util/fs'

// ============================================================================
// Constants & Types
// ============================================================================

export const STANDARD_ROLES = ['tank', 'face', 'scout', 'healer', 'leader'] as const
export type StandardRole = (typeof STANDARD_ROLES)[number]

export const BOND_TYPES = ['alliance', 'rivalry', 'neutral'] as const
export type BondType = (typeof BOND_TYPES)[number]

export const LOW_COHESION_THRESHOLD = 0.3
export const HIGH_COHESION_THRESHOLD = 0.7
export const COHESION_MODIFIER_TTL_MS = 300_000 // 5 minutes
export const COHESION_DECAY_RATE = 0.005

export const MAX_PARTY_MEMBERS = 24
export const MAX_BONDS = 50
export const MAX_MODIFIERS = 20

const MAX_NAME_LEN = 48
const MAX_ROLE_LEN = 32
const MAX_SOURCE_LEN = 32

export type CohesionBand = 'fracturing' | 'steady' | 'united'

export interface PartyMember {
  id: string
  name: string
  sheetId: string | null
  role: string | null
  roleLocked: boolean
  addedAt: number
}

export interface CohesionModifier {
  value: number
  source: string
  timestamp: number
}

export interface PartyState {
  members: PartyMember[]
  /** Fallback Seven RelationshipEntry storage used ONLY when neither member has a Seven character sheet. */
  bonds: RelationshipEntry[]
  modifiers: CohesionModifier[]
  updatedAt: number
}

export interface ResolvedBond {
  id: string
  memberAId: string
  memberAName: string
  memberBId: string
  memberBName: string
  bond: BondType
  strength: number
  affinity: number
  stance: RelationStance
  source: 'sheet' | 'party'
  updatedAt: number
}

export interface CohesionSummary {
  score: number
  percent: number
  band: CohesionBand
  lowThreshold: number
  highThreshold: number
  dramaAlert: boolean
  enhancedSynergy: boolean
  activeModifierSum: number
}

export interface RoleCoverage {
  assignedByRole: Record<StandardRole, string[]>
  customRoles: { role: string; members: string[] }[]
  missingCoreRoles: StandardRole[]
  overlappingRoles: string[]
  unassignedMembers: string[]
  coverageScore: number
}

export interface PartyReport {
  memberCount: number
  members: {
    id: string
    name: string
    role: string | null
    roleLocked: boolean
    sheetLinked: boolean
  }[]
  bonds: ResolvedBond[]
  cohesion: CohesionSummary
  roles: RoleCoverage
  promptHint?: string
}

export interface SheetContextHint {
  sessionId?: string | null
  agentId?: string | null
}

/**
 * Bridge into Seven's character-sheet relationship storage so party bonds reuse
 * sheet holds whenever a member maps to a Seven character sheet.
 */
export interface SheetRelationshipBridge {
  resolveSheetId(ref: string, ctx?: SheetContextHint): string | null
  readRelationships(sheetId: string, ctx?: SheetContextHint): RelationshipEntry[]
  writeRelationships(sheetId: string, list: RelationshipEntry[], ctx?: SheetContextHint): void
}

// ============================================================================
// Default Seven Sheet Bridge (offline, no DOM, graceful fallback)
// ============================================================================

function activeWorld(ctx?: SheetContextHint): string | null {
  if (!ctx) return null
  try {
    return bindingOrNull(ctx.agentId ?? null)?.worldId ?? (ctx.sessionId ? sessionWorld(ctx.sessionId, ctx.agentId ?? null) : null)
  } catch {
    return null
  }
}

export const sevenSheetBridge: SheetRelationshipBridge = {
  resolveSheetId(ref: string, ctx?: SheetContextHint): string | null {
    try {
      return findSheet(ref, activeWorld(ctx))
    } catch {
      return null
    }
  },
  readRelationships(sheetId: string, ctx?: SheetContextHint): RelationshipEntry[] {
    try {
      const campaign = campaignOf(ctx?.sessionId ?? null)
      const held = holdsOf(sheetId, campaign)
      const merged: RelationshipEntry[] = []
      const seen = new Set<string>()
      for (const h of held) {
        for (const rel of h.hold.relationships) {
          if (seen.has(rel.id)) continue
          seen.add(rel.id)
          merged.push(rel)
        }
      }
      return merged
    } catch {
      return []
    }
  },
  writeRelationships(sheetId: string, list: RelationshipEntry[], ctx?: SheetContextHint): void {
    const campaign = campaignOf(ctx?.sessionId ?? null)
    const held = holdsOf(sheetId, campaign)
    if (!held.length) return
    saveHold(sheetId, held[0].campaign, { ...held[0].hold, relationships: list })
  }
}

// ============================================================================
// Sanitization (Weaver Care: labels, IDs, scores ONLY — never raw user text)
// ============================================================================

function stripControl(raw: string): string {
  return raw.replace(/[\r\n\t\x00-\x1F\x7F]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function sanitizeMemberName(raw: string): string {
  const cleaned = stripControl(raw)
  if (!cleaned) throw new ToolError('Member name cannot be empty.')
  if (cleaned.length > MAX_NAME_LEN) {
    throw new ToolError(`Member name must be a concise label (at most ${MAX_NAME_LEN} characters).`)
  }
  return cleaned
}

export function sanitizeRoleLabel(raw: string): string {
  const cleaned = stripControl(raw).toLowerCase()
  if (!cleaned) throw new ToolError('Role label cannot be empty.')
  if (cleaned.length > MAX_ROLE_LEN) {
    throw new ToolError(`Role must be a concise label (at most ${MAX_ROLE_LEN} characters), e.g. tank, face, scout, healer, leader, or a short custom role.`)
  }
  const normalized = cleaned.replace(/[^a-z0-9 _-]+/g, '').replace(/\s+/g, ' ').trim()
  if (!normalized) {
    throw new ToolError('Role must contain letters or numbers (e.g. tank, face, scout, healer, leader, or a short custom label).')
  }
  if (normalized.split(' ').length > 3) {
    throw new ToolError('Role must be a short label (1-3 words max), not free-form prose.')
  }
  return normalized
}

export function isStandardRole(role: string): role is StandardRole {
  return (STANDARD_ROLES as readonly string[]).includes(role)
}

export function sanitizeBondType(raw: string): BondType {
  const clean = stripControl(raw).toLowerCase()
  if ((BOND_TYPES as readonly string[]).includes(clean)) {
    return clean as BondType
  }
  throw new ToolError(`Invalid bond type "${raw}". Must be one of: ${BOND_TYPES.join(', ')}.`)
}

export function sanitizeModifierSource(raw: string): string {
  const cleaned = stripControl(raw).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
  return (cleaned || 'event').slice(0, MAX_SOURCE_LEN)
}

// ============================================================================
// Bond <-> Seven RelationshipEntry Mapping
// ============================================================================

export function pairBondId(idA: string, idB: string): string {
  const [first, second] = [idA, idB].sort()
  return `rel_party_${first}__${second}`
}

export function normalizeBondScore(
  bond: BondType,
  rawStrength?: number | null
): { affinity: number; strength: number; stance: RelationStance } {
  if (rawStrength !== undefined && rawStrength !== null && !Number.isFinite(rawStrength)) {
    throw new ToolError('Bond strength must be a finite number.')
  }

  if (bond === 'alliance') {
    const mag = rawStrength === undefined || rawStrength === null
      ? 50
      : Math.max(0, Math.min(100, Math.round(Math.abs(rawStrength))))
    const stance: RelationStance = mag >= 80 ? 'devoted' : mag >= 40 ? 'allied' : 'friendly'
    return { affinity: mag, strength: mag, stance }
  }

  if (bond === 'rivalry') {
    const mag = rawStrength === undefined || rawStrength === null
      ? 50
      : Math.max(0, Math.min(100, Math.round(Math.abs(rawStrength))))
    const stance: RelationStance = mag >= 80 ? 'hostile' : mag >= 40 ? 'unfriendly' : 'wary'
    return { affinity: -mag, strength: mag, stance }
  }

  // neutral
  const signed = rawStrength === undefined || rawStrength === null
    ? 0
    : Math.max(-20, Math.min(20, Math.round(rawStrength)))
  return { affinity: signed, strength: Math.abs(signed), stance: 'neutral' }
}

export function bondFromRelationship(entry: RelationshipEntry): {
  bond: BondType
  strength: number
  affinity: number
  stance: RelationStance
} {
  const roleLower = (entry.role || '').trim().toLowerCase()
  const stance = entry.stance
  let bond: BondType
  if (roleLower === 'alliance' || roleLower === 'rivalry' || roleLower === 'neutral') {
    bond = roleLower
  } else if (stance === 'devoted' || stance === 'allied' || stance === 'friendly') {
    bond = 'alliance'
  } else if (stance === 'wary' || stance === 'unfriendly' || stance === 'hostile') {
    bond = 'rivalry'
  } else if (typeof entry.affinity === 'number' && entry.affinity > 20) {
    bond = 'alliance'
  } else if (typeof entry.affinity === 'number' && entry.affinity < -20) {
    bond = 'rivalry'
  } else {
    bond = 'neutral'
  }

  const defaultAffinity =
    stance === 'devoted' ? 90
    : stance === 'allied' ? 65
    : stance === 'friendly' ? 35
    : stance === 'wary' ? -25
    : stance === 'unfriendly' ? -55
    : stance === 'hostile' ? -85
    : 0

  const rawAff = typeof entry.affinity === 'number' ? Math.max(-100, Math.min(100, Math.round(entry.affinity))) : defaultAffinity
  return {
    bond,
    strength: Math.abs(rawAff),
    affinity: rawAff,
    stance
  }
}

// ============================================================================
// Cohesion & Role Analytics (ported from WhimWeaver party-dynamics & role-mapper)
// ============================================================================

export function calculateCohesion(
  bonds: Pick<ResolvedBond, 'affinity'>[],
  modifiers: CohesionModifier[] = [],
  now = Date.now()
): CohesionSummary {
  let baseCohesion = 0.5
  if (bonds.length > 0) {
    let total = 0
    for (const b of bonds) {
      const normalized = Math.max(0, Math.min(1, (b.affinity + 100) / 200))
      total += normalized
    }
    baseCohesion = total / bonds.length
  }

  let modifierSum = 0
  for (const mod of modifiers) {
    const age = now - mod.timestamp
    if (age < 0 || age > COHESION_MODIFIER_TTL_MS) continue
    const fade = 1 - age / COHESION_MODIFIER_TTL_MS
    modifierSum += mod.value * fade
  }

  const score = Math.round(Math.max(0, Math.min(1, baseCohesion + modifierSum)) * 1000) / 1000
  const percent = Math.round(score * 100)
  const band: CohesionBand =
    score < LOW_COHESION_THRESHOLD
      ? 'fracturing'
      : score > HIGH_COHESION_THRESHOLD
        ? 'united'
        : 'steady'

  return {
    score,
    percent,
    band,
    lowThreshold: LOW_COHESION_THRESHOLD,
    highThreshold: HIGH_COHESION_THRESHOLD,
    dramaAlert: score < LOW_COHESION_THRESHOLD,
    enhancedSynergy: score > HIGH_COHESION_THRESHOLD,
    activeModifierSum: Math.round(modifierSum * 1000) / 1000
  }
}

/**
 * Pure deterministic passive decay ported from WhimWeaver party-dynamics.js:
 * nudges non-zero affinities back toward 0 (neutral) without timers.
 */
export function applyCohesionDecay(
  bonds: RelationshipEntry[],
  decayRate = COHESION_DECAY_RATE
): RelationshipEntry[] {
  const step = Math.max(0, decayRate * 100)
  return bonds.map((entry) => {
    if (typeof entry.affinity !== 'number' || entry.affinity === 0) return entry
    const nextAffinity =
      entry.affinity > 0
        ? Math.max(0, Math.round(entry.affinity - step))
        : Math.min(0, Math.round(entry.affinity + step))
    const nextBond: BondType = nextAffinity > 0 ? 'alliance' : nextAffinity < 0 ? 'rivalry' : 'neutral'
    const normalized = normalizeBondScore(nextBond, nextAffinity)
    return {
      ...entry,
      role: nextBond,
      stance: normalized.stance,
      affinity: normalized.affinity,
      updatedAt: Date.now()
    }
  })
}

export function analyzeRoles(members: PartyMember[]): RoleCoverage {
  const assignedByRole: Record<StandardRole, string[]> = {
    tank: [],
    face: [],
    scout: [],
    healer: [],
    leader: []
  }
  const customMap = new Map<string, string[]>()
  const unassignedMembers: string[] = []

  for (const m of members) {
    if (!m.role) {
      unassignedMembers.push(m.name)
      continue
    }
    if (isStandardRole(m.role)) {
      assignedByRole[m.role].push(m.name)
    } else {
      const list = customMap.get(m.role) ?? []
      list.push(m.name)
      customMap.set(m.role, list)
    }
  }

  const missingCoreRoles = STANDARD_ROLES.filter((r) => assignedByRole[r].length === 0)
  const overlappingRoles: string[] = []
  for (const r of STANDARD_ROLES) {
    if (assignedByRole[r].length > 1) overlappingRoles.push(r)
  }
  const customRoles: { role: string; members: string[] }[] = []
  for (const [role, list] of customMap.entries()) {
    customRoles.push({ role, members: list })
    if (list.length > 1) overlappingRoles.push(role)
  }

  const filledCore = STANDARD_ROLES.length - missingCoreRoles.length
  const coverageScore = Math.round((filledCore / STANDARD_ROLES.length) * 1000) / 1000

  return {
    assignedByRole,
    customRoles,
    missingCoreRoles,
    overlappingRoles,
    unassignedMembers,
    coverageScore
  }
}

// ============================================================================
// Party Store (persists labels/ids/scores only; delegates sheet bonds to Seven)
// ============================================================================

function emptyState(): PartyState {
  return {
    members: [],
    bonds: [],
    modifiers: [],
    updatedAt: Date.now()
  }
}

function cleanMember(raw: unknown): PartyMember | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.name !== 'string' || !r.name.trim()) return null
  const name = stripControl(r.name).slice(0, MAX_NAME_LEN)
  const id = typeof r.id === 'string' && r.id.trim() ? toId(r.id) : toId(name)
  if (!id) return null
  const sheetId = typeof r.sheetId === 'string' && r.sheetId.trim() ? r.sheetId.trim() : null
  const rawRole = typeof r.role === 'string' && r.role.trim() ? stripControl(r.role).toLowerCase().slice(0, MAX_ROLE_LEN) : null
  const roleLocked = r.roleLocked === true
  const addedAt = typeof r.addedAt === 'number' && Number.isFinite(r.addedAt) ? r.addedAt : Date.now()
  return { id, name, sheetId, role: rawRole, roleLocked, addedAt }
}

function cleanModifier(raw: unknown, now: number): CohesionModifier | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const value = typeof r.value === 'number' && Number.isFinite(r.value) ? Math.max(-1, Math.min(1, r.value)) : null
  const timestamp = typeof r.timestamp === 'number' && Number.isFinite(r.timestamp) ? r.timestamp : null
  if (value === null || timestamp === null) return null
  if (now - timestamp > COHESION_MODIFIER_TTL_MS) return null
  const source = typeof r.source === 'string' ? sanitizeModifierSource(r.source) : 'event'
  return { value, source, timestamp }
}

function cleanState(raw: unknown, now = Date.now()): PartyState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyState()
  const r = raw as Record<string, unknown>
  const seen = new Set<string>()
  const members: PartyMember[] = []
  for (const item of Array.isArray(r.members) ? r.members : []) {
    const m = cleanMember(item)
    if (!m || seen.has(m.id)) continue
    seen.add(m.id)
    members.push(m)
  }
  const bonds = cleanRelationships(r.bonds).map((b) => ({
    ...b,
    notes: '',
    secret: undefined
  }))
  const modifiers: CohesionModifier[] = []
  for (const item of Array.isArray(r.modifiers) ? r.modifiers : []) {
    const mod = cleanModifier(item, now)
    if (mod) modifiers.push(mod)
  }
  const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : now
  return {
    members: members.slice(0, MAX_PARTY_MEMBERS),
    bonds: bonds.slice(-MAX_BONDS),
    modifiers: modifiers.slice(-MAX_MODIFIERS),
    updatedAt
  }
}

function findSheetRelationshipTo(
  list: RelationshipEntry[],
  targetMember: PartyMember
): RelationshipEntry | null {
  const targetRef = targetMember.sheetId ? `sheet/${targetMember.sheetId}`.toLowerCase() : null
  for (const entry of list) {
    if (targetRef && entry.ref && entry.ref.toLowerCase() === targetRef) return entry
    if (toId(entry.target) === targetMember.id) return entry
  }
  return null
}

export class PartyStore {
  private readonly filePath: string
  private readonly bridge: SheetRelationshipBridge

  constructor(dataDir: string, bridge: SheetRelationshipBridge = sevenSheetBridge) {
    this.filePath = path.join(dataDir, 'party.json')
    this.bridge = bridge
  }

  load(now = Date.now()): PartyState {
    if (!fs.existsSync(this.filePath)) return emptyState()
    try {
      return cleanState(readJson<unknown>(this.filePath, emptyState()), now)
    } catch {
      return emptyState()
    }
  }

  save(state: PartyState): void {
    const dir = path.dirname(this.filePath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    const sanitized = cleanState({ ...state, updatedAt: Date.now() })
    writeJson(this.filePath, sanitized)
  }

  private findMember(state: PartyState, query: string): PartyMember | null {
    const trimmed = stripControl(query)
    if (!trimmed) return null
    const id = toId(trimmed)
    return (
      state.members.find((m) => m.id === id) ??
      state.members.find((m) => m.name.toLowerCase() === trimmed.toLowerCase()) ??
      state.members.find((m) => m.sheetId !== null && m.sheetId === trimmed) ??
      null
    )
  }

  addMember(
    rawName: string,
    opts?: { role?: string | null; ctx?: SheetContextHint; now?: number }
  ): { member: PartyMember; added: boolean; partySize: number } {
    const rawClean = sanitizeMemberName(rawName)
    const isAtLink = /^@[a-z][\w.-]*:/i.test(rawClean)
    const stripped = stripRef(rawClean)
    const name = isAtLink ? sanitizeMemberName(showName(stripped)) : rawClean
    const id = toId(stripped)
    if (!id) throw new ToolError(`Member name "${rawClean}" does not produce a valid identifier.`)
    const role = opts?.role ? sanitizeRoleLabel(opts.role) : null
    const now = opts?.now ?? Date.now()

    const state = this.load(now)
    const existing = this.findMember(state, rawClean) ?? this.findMember(state, name)
    if (existing) {
      if (role && !existing.roleLocked) {
        existing.role = role
        this.save(state)
      }
      return { member: existing, added: false, partySize: state.members.length }
    }

    if (state.members.length >= MAX_PARTY_MEMBERS) {
      throw new ToolError(`Party is full (max ${MAX_PARTY_MEMBERS} members). Remove a member before adding another.`)
    }

    const sheetId = this.bridge.resolveSheetId(rawClean, opts?.ctx)
    const member: PartyMember = {
      id,
      name,
      sheetId,
      role,
      roleLocked: false,
      addedAt: now
    }
    state.members.push(member)
    this.save(state)
    return { member, added: true, partySize: state.members.length }
  }

  removeMember(
    rawQuery: string,
    now = Date.now()
  ): { removed: PartyMember; removedFallbackBonds: number; partySize: number } {
    const state = this.load(now)
    const target = this.findMember(state, rawQuery)
    if (!target) {
      throw new ToolError(`Party member "${rawQuery}" not found.`)
    }

    state.members = state.members.filter((m) => m.id !== target.id)

    // Remove fallback bonds referencing this member via Seven's applyRelationshipRemove
    const memberTag = `member:${target.id}`
    const toRemoveIds = state.bonds
      .filter((b) => (b.tags ?? []).includes(memberTag) || b.id.includes(`_${target.id}__`) || b.id.endsWith(`__${target.id}`))
      .map((b) => b.id)

    let bonds = state.bonds
    let removedFallbackBonds = 0
    for (const relId of toRemoveIds) {
      const res = applyRelationshipRemove(bonds, relId, 'person')
      bonds = res.list
      removedFallbackBonds++
    }
    state.bonds = bonds

    this.save(state)
    return { removed: target, removedFallbackBonds, partySize: state.members.length }
  }

  assignRole(
    rawMember: string,
    rawRole: string,
    opts?: { locked?: boolean | null; now?: number }
  ): {
    member: PartyMember
    previousRole: string | null
    isStandard: boolean
    coverage: RoleCoverage
  } {
    const state = this.load(opts?.now ?? Date.now())
    const member = this.findMember(state, rawMember)
    if (!member) {
      throw new ToolError(`Party member "${rawMember}" is not in the party. Add them with party_add first.`)
    }

    const role = sanitizeRoleLabel(rawRole)
    const previousRole = member.role
    member.role = role
    if (opts?.locked !== undefined && opts?.locked !== null) {
      member.roleLocked = opts.locked
    }

    this.save(state)
    return {
      member,
      previousRole,
      isStandard: isStandardRole(role),
      coverage: analyzeRoles(state.members)
    }
  }

  setBond(
    rawMemberA: string,
    rawMemberB: string,
    rawBond: string,
    rawStrength?: number | null,
    opts?: { ctx?: SheetContextHint; now?: number }
  ): {
    entry: RelationshipEntry
    created: boolean
    bond: BondType
    strength: number
    affinity: number
    stance: RelationStance
    storage: 'sheet' | 'party'
    memberA: PartyMember
    memberB: PartyMember
    cohesion: CohesionSummary
  } {
    const now = opts?.now ?? Date.now()
    const state = this.load(now)
    const memberA = this.findMember(state, rawMemberA)
    if (!memberA) {
      throw new ToolError(`Party member "${rawMemberA}" is not in the party. Add them with party_add first.`)
    }
    const memberB = this.findMember(state, rawMemberB)
    if (!memberB) {
      throw new ToolError(`Party member "${rawMemberB}" is not in the party. Add them with party_add first.`)
    }
    if (memberA.id === memberB.id) {
      throw new ToolError(`Cannot set a bond between "${memberA.name}" and themselves.`)
    }

    const bond = sanitizeBondType(rawBond)
    const { affinity, strength, stance } = normalizeBondScore(bond, rawStrength)

    // Refresh sheet links in case a character sheet was created after party_add
    if (!memberA.sheetId) memberA.sheetId = this.bridge.resolveSheetId(memberA.name, opts?.ctx)
    if (!memberB.sheetId) memberB.sheetId = this.bridge.resolveSheetId(memberB.name, opts?.ctx)

    let primaryEntry: RelationshipEntry | null = null
    let created = false
    let storage: 'sheet' | 'party' = 'party'

    // Reuse Seven's character-sheet relationship storage whenever a member has a sheet
    if (memberA.sheetId) {
      const listA = this.bridge.readRelationships(memberA.sheetId, opts?.ctx)
      const existingA = findSheetRelationshipTo(listA, memberB)
      const resA = applyRelationshipUpsert(listA, {
        id: existingA?.id ?? null,
        target: memberB.name,
        ...(memberB.sheetId ? { ref: `sheet/${memberB.sheetId}` } : {}),
        category: 'person',
        role: bond,
        stance,
        affinity,
        notes: '',
        tags: ['party', `bond:${bond}`]
      })
      this.bridge.writeRelationships(memberA.sheetId, resA.list, opts?.ctx)
      primaryEntry = resA.entry
      created = resA.created
      storage = 'sheet'
    }

    if (memberB.sheetId) {
      const listB = this.bridge.readRelationships(memberB.sheetId, opts?.ctx)
      const existingB = findSheetRelationshipTo(listB, memberA)
      const resB = applyRelationshipUpsert(listB, {
        id: existingB?.id ?? null,
        target: memberA.name,
        ...(memberA.sheetId ? { ref: `sheet/${memberA.sheetId}` } : {}),
        category: 'person',
        role: bond,
        stance,
        affinity,
        notes: '',
        tags: ['party', `bond:${bond}`]
      })
      this.bridge.writeRelationships(memberB.sheetId, resB.list, opts?.ctx)
      if (!primaryEntry) {
        primaryEntry = resB.entry
        created = resB.created
      }
      storage = 'sheet'
    }

    const fallbackId = pairBondId(memberA.id, memberB.id)
    if (storage === 'sheet') {
      // Do not duplicate storage when backed by Seven sheet relationships
      if (state.bonds.some((b) => b.id === fallbackId)) {
        state.bonds = applyRelationshipRemove(state.bonds, fallbackId, 'person').list
      }
    } else {
      const [first, second] = memberA.id < memberB.id ? [memberA, memberB] : [memberB, memberA]
      const res = applyRelationshipUpsert(state.bonds, {
        id: fallbackId,
        target: `${first.name} <-> ${second.name}`,
        category: 'person',
        role: bond,
        stance,
        affinity,
        notes: '',
        tags: ['party', `bond:${bond}`, `member:${first.id}`, `member:${second.id}`]
      })
      state.bonds = res.list
      primaryEntry = res.entry
      created = res.created
    }

    this.save(state)
    const resolvedBonds = this.resolveBonds(state, opts?.ctx)
    const cohesion = calculateCohesion(resolvedBonds, state.modifiers, now)

    return {
      entry: primaryEntry!,
      created,
      bond,
      strength,
      affinity,
      stance,
      storage,
      memberA,
      memberB,
      cohesion
    }
  }

  addCohesionModifier(value: number, source: string, now = Date.now()): CohesionSummary {
    if (!Number.isFinite(value)) throw new ToolError('Cohesion modifier must be a finite number.')
    const state = this.load(now)
    state.modifiers.push({
      value: Math.max(-1, Math.min(1, value)),
      source: sanitizeModifierSource(source),
      timestamp: now
    })
    this.save(state)
    const bonds = this.resolveBonds(state)
    return calculateCohesion(bonds, state.modifiers, now)
  }

  resolveBonds(state: PartyState, ctx?: SheetContextHint): ResolvedBond[] {
    const resolved: ResolvedBond[] = []
    const sheetCache = new Map<string, RelationshipEntry[]>()

    const getSheetRels = (sheetId: string): RelationshipEntry[] => {
      if (!sheetCache.has(sheetId)) {
        sheetCache.set(sheetId, this.bridge.readRelationships(sheetId, ctx))
      }
      return sheetCache.get(sheetId)!
    }

    for (let i = 0; i < state.members.length; i++) {
      for (let j = i + 1; j < state.members.length; j++) {
        const a = state.members[i]
        const b = state.members[j]

        const relAB = a.sheetId ? findSheetRelationshipTo(getSheetRels(a.sheetId), b) : null
        const relBA = b.sheetId ? findSheetRelationshipTo(getSheetRels(b.sheetId), a) : null

        if (relAB || relBA) {
          const parsedA = relAB ? bondFromRelationship(relAB) : null
          const parsedB = relBA ? bondFromRelationship(relBA) : null
          const primary =
            parsedA && parsedB
              ? (relAB!.updatedAt >= relBA!.updatedAt ? parsedA : parsedB)
              : (parsedA ?? parsedB)!
          const avgAffinity =
            parsedA && parsedB
              ? Math.round((parsedA.affinity + parsedB.affinity) / 2)
              : primary.affinity
          resolved.push({
            id: (relAB ?? relBA)!.id,
            memberAId: a.id,
            memberAName: a.name,
            memberBId: b.id,
            memberBName: b.name,
            bond: primary.bond,
            strength: Math.abs(avgAffinity),
            affinity: avgAffinity,
            stance: primary.stance,
            source: 'sheet',
            updatedAt: Math.max(relAB?.updatedAt ?? 0, relBA?.updatedAt ?? 0)
          })
          continue
        }

        const fid = pairBondId(a.id, b.id)
        const fallback = state.bonds.find((entry) => entry.id === fid)
        if (fallback) {
          const parsed = bondFromRelationship(fallback)
          resolved.push({
            id: fallback.id,
            memberAId: a.id,
            memberAName: a.name,
            memberBId: b.id,
            memberBName: b.name,
            bond: parsed.bond,
            strength: parsed.strength,
            affinity: parsed.affinity,
            stance: parsed.stance,
            source: 'party',
            updatedAt: fallback.updatedAt
          })
        }
      }
    }

    return resolved
  }

  buildReport(opts?: { includePromptHint?: boolean; ctx?: SheetContextHint; now?: number }): PartyReport {
    const now = opts?.now ?? Date.now()
    const state = this.load(now)
    const bonds = this.resolveBonds(state, opts?.ctx)
    const cohesion = calculateCohesion(bonds, state.modifiers, now)
    const roles = analyzeRoles(state.members)

    const report: PartyReport = {
      memberCount: state.members.length,
      members: state.members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        roleLocked: m.roleLocked,
        sheetLinked: m.sheetId !== null
      })),
      bonds,
      cohesion,
      roles
    }

    if (opts?.includePromptHint) {
      const parts: string[] = [
        `members=${report.memberCount}`,
        `cohesion=${cohesion.percent}% (${cohesion.band})`
      ]
      if (cohesion.dramaAlert) parts.push('alert=party_discord')
      if (cohesion.enhancedSynergy) parts.push('bonus=high_cohesion_synergy')
      if (roles.missingCoreRoles.length) parts.push(`gaps=${roles.missingCoreRoles.join(',')}`)
      report.promptHint = `[PARTY: ${parts.join(' | ')}]`
    }

    return report
  }
}
