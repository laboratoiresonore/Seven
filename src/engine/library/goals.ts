/**
 * Goals, Stances, Arcs, and Memories for character sheets in Seven.
 * 
 * Schema for relationship records that encode character goals, stances, arcs, and motivations.
 * These are stored as part of `sheet.relationships[]` with a `category` field.
 */

export type RelationshipCategory = 'goal' | 'stance' | 'arc' | 'motivation' | 'memory'
export type RelationshipRole = 'primary' | 'secondary' | 'background' | 'combat' | 'character'

export interface RelationshipEntry {
  id: string
  target: string
  category: RelationshipCategory
  role?: RelationshipRole
  notes?: string
  createdAt?: number
  updatedAt?: number
}

export interface GoalEntry extends RelationshipEntry {
  category: 'goal'
}

export interface StanceEntry extends RelationshipEntry {
  category: 'stance'
}

export interface ArcEntry extends RelationshipEntry {
  category: 'arc'
}

export interface MotivationEntry extends RelationshipEntry {
  category: 'motivation'
}

export interface MemoryEntry extends RelationshipEntry {
  category: 'memory'
}

export type CategoryEntry = GoalEntry | StanceEntry | ArcEntry | MotivationEntry | MemoryEntry

// ============================================================================
// Goal Kind Definition
// ============================================================================

export const GOAL_KIND = 'goal' as const
export const STANCE_KIND = 'stance' as const
export const ARC_KIND = 'arc' as const
export const MOTIVATION_KIND = 'motivation' as const
export const MEMORY_KIND = 'memory' as const

export const GOAL_LABEL = 'Goal'
export const STANCE_LABEL = 'Stance'
export const ARC_LABEL = 'Arc'
export const MOTIVATION_LABEL = 'Motivation'
export const MEMORY_LABEL = 'Memory'

// ============================================================================
// Schema Validation Helpers
// ============================================================================

export function isValidCategory(cat: string): cat is RelationshipCategory {
  return ['goal', 'stance', 'arc', 'motivation', 'memory'].includes(cat)
}

export function isValidRole(role: string): role is RelationshipRole {
  return ['primary', 'secondary', 'background', 'combat', 'character'].includes(role)
}

export function isRelationshipEntry(obj: unknown): obj is RelationshipEntry {
  if (typeof obj !== 'object' || obj === null) return false
  const r = obj as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    typeof r.target === 'string' &&
    isValidCategory(r.category as string) &&
    (r.role === undefined || isValidRole(r.role as string)) &&
    (r.notes === undefined || typeof r.notes === 'string') &&
    (r.createdAt === undefined || typeof r.createdAt === 'number') &&
    (r.updatedAt === undefined || typeof r.updatedAt === 'number')
  )
}

export function isNewRelationship(entry: RelationshipEntry): boolean {
  return typeof entry.createdAt === 'undefined' || entry.createdAt === 0
}

// ============================================================================
// Type Definitions for Sheet Integration
// ============================================================================

export interface SheetWithRelationships {
  relationships?: RelationshipEntry[]
  [key: string]: unknown
}

export interface RelationshipUpdate {
  target: string
  category: RelationshipCategory
  role?: RelationshipRole
  notes?: string
  createdAt?: number
  updatedAt?: number
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Filter relationships by category
 */
export function filterByCategory(
  relationships: RelationshipEntry[],
  category: RelationshipCategory
): RelationshipEntry[] {
  return relationships.filter(r => r.category === category)
}

/**
 * Find a relationship by target and category
 */
export function findRelationship(
  relationships: RelationshipEntry[],
  target: string,
  category: RelationshipCategory
): RelationshipEntry | undefined {
  return relationships.find(
    r => r.target === target && r.category === category
  )
}

/**
 * Add or update a relationship (upsert)
 */
export function upsertRelationship(
  relationships: RelationshipEntry[],
  entry: RelationshipEntry
): RelationshipEntry[] {
  const idx = relationships.findIndex(
    r => r.target === entry.target && r.category === entry.category
  )
  
  if (idx >= 0) {
    return [
      ...relationships.slice(0, idx),
      { ...relationships[idx], ...entry, updatedAt: Date.now() },
      ...relationships.slice(idx + 1)
    ]
  }
  
  return [...relationships, { ...entry, createdAt: Date.now(), updatedAt: Date.now() }]
}

/**
 * Remove a relationship by target and category
 */
export function removeRelationship(
  relationships: RelationshipEntry[],
  target: string,
  category: RelationshipCategory
): RelationshipEntry[] {
  return relationships.filter(
    r => !(r.target === target && r.category === category)
  )
}

/**
 * Get current goals (latest goal for each target, prioritizing most recent)
 */
export function getCurrentGoals(relationships: RelationshipEntry[]): GoalEntry[] {
  const goals = filterByCategory(relationships, 'goal') as GoalEntry[]
  const byTarget = new Map<string, GoalEntry>()
  
  for (const g of goals) {
    const existing = byTarget.get(g.target)
    if (!existing || (g.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      byTarget.set(g.target, g)
    }
  }
  
  return Array.from(byTarget.values())
}

/**
 * Get current stance (latest stance)
 */
export function getCurrentStance(relationships: RelationshipEntry[]): StanceEntry | undefined {
  const stances = filterByCategory(relationships, 'stance') as StanceEntry[]
  if (stances.length === 0) return undefined
  
  return stances.reduce((latest, current) =>
    (current.updatedAt ?? 0) > (latest.updatedAt ?? 0) ? current : latest
  )
}

/**
 * Get all arcs (sorted by createdAt, oldest first)
 */
export function getArcs(relationships: RelationshipEntry[]): ArcEntry[] {
  return filterByCategory(relationships, 'arc') as ArcEntry[]
}
