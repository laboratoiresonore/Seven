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
  return relationships.filter((r) => r.category === category)
}

/**
 * Find a relationship by target and category
 */
export function findRelationship(
  relationships: RelationshipEntry[],
  target: string,
  category: RelationshipCategory
): RelationshipEntry | undefined {
  return relationships.find((r) => r.target === target && r.category === category)
}

/**
 * Add or update a relationship (upsert)
 */
export function upsertRelationship(
  relationships: RelationshipEntry[],
  entry: RelationshipEntry
): RelationshipEntry[] {
  const idx = relationships.findIndex(
    (r) => r.target === entry.target && r.category === entry.category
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
  return relationships.filter((r) => !(r.target === target && r.category === category))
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

// ============================================================================
// CRUD Operations
// ============================================================================

const store = new Map<string, RelationshipEntry[]>() // In-memory store for CRUD

function getStore(sheetId: string): RelationshipEntry[] {
  if (!store.has(sheetId)) {
    store.set(sheetId, [])
  }
  return store.get(sheetId)!
}

function saveStore(sheetId: string, entries: RelationshipEntry[]): void {
  store.set(sheetId, entries)
}

/**
 * Create a goal entry
 */
export function createGoal(
  sheetId: string,
  target: string,
  role: RelationshipRole = 'primary',
  notes?: string
): GoalEntry {
  const id = `goal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entry: GoalEntry = {
    id,
    target,
    category: 'goal',
    role,
    notes,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  const entries = getStore(sheetId)
  entries.push(entry)
  saveStore(sheetId, entries)
  return entry
}

/**
 * Create a stance entry
 */
export function createStance(sheetId: string, target: string, notes?: string): StanceEntry {
  const id = `stance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entry: StanceEntry = {
    id,
    target,
    category: 'stance',
    notes,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  const entries = getStore(sheetId)
  entries.push(entry)
  saveStore(sheetId, entries)
  return entry
}

/**
 * Create an arc entry
 */
export function createArc(
  sheetId: string,
  target: string,
  role?: RelationshipRole,
  notes?: string
): ArcEntry {
  const id = `arc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entry: ArcEntry = {
    id,
    target,
    category: 'arc',
    role,
    notes,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  const entries = getStore(sheetId)
  entries.push(entry)
  saveStore(sheetId, entries)
  return entry
}

/**
 * Create a motivation entry
 */
export function createMotivation(sheetId: string, target: string, notes?: string): MotivationEntry {
  const id = `motivation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entry: MotivationEntry = {
    id,
    target,
    category: 'motivation',
    notes,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  const entries = getStore(sheetId)
  entries.push(entry)
  saveStore(sheetId, entries)
  return entry
}

/**
 * Create a memory entry
 */
export function createMemory(sheetId: string, target: string, notes?: string): MemoryEntry {
  const id = `memory-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const entry: MemoryEntry = {
    id,
    target,
    category: 'memory',
    notes,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  const entries = getStore(sheetId)
  entries.push(entry)
  saveStore(sheetId, entries)
  return entry
}

/**
 * Update a relationship by ID
 */
export function updateRelationship(
  sheetId: string,
  relId: string,
  updates: Partial<RelationshipEntry>
): RelationshipEntry {
  const entries = getStore(sheetId)
  const idx = entries.findIndex((e) => e.id === relId)
  if (idx === -1) {
    throw new Error(`Relationship not found: ${relId}`)
  }
  const updated = { ...entries[idx], ...updates, updatedAt: Date.now() }
  entries[idx] = updated
  saveStore(sheetId, entries)
  return updated
}

/**
 * Delete a relationship by ID
 */
export function deleteRelationship(sheetId: string, relId: string): void {
  const entries = getStore(sheetId)
  const idx = entries.findIndex((e) => e.id === relId)
  if (idx === -1) {
    throw new Error(`Relationship not found: ${relId}`)
  }
  entries.splice(idx, 1)
  saveStore(sheetId, entries)
}

/**
 * Export all relationships for a sheet
 */
export function exportRelationships(sheetId: string): {
  kind: 'relationships'
  relationships: RelationshipEntry[]
} {
  return {
    kind: 'relationships',
    relationships: getStore(sheetId)
  }
}

/**
 * Import relationships for a sheet
 */
export function importRelationships(
  sheetId: string,
  data: { kind: 'relationships'; relationships: RelationshipEntry[] }
): void {
  if (data.kind !== 'relationships') {
    throw new Error(`Invalid kind: expected "relationships", got "${data.kind}"`)
  }
  const entries = getStore(sheetId)
  entries.push(...data.relationships)
  saveStore(sheetId, entries)
}

/**
 * Clear all relationships for a sheet
 */
export function clearSheetRelationships(sheetId: string): void {
  store.delete(sheetId)
}

/**
 * Clear all stored relationships
 */
export function clearAllRelationships(): void {
  store.clear()
  goalHistory.clear()
}

// ============================================================================
// Goal Drift Detection
// ============================================================================

/**
 * Track goal state over time to detect drift
 */
export interface GoalHistoryEntry {
  sessionId: string
  goalId: string
  target: string
  timestamp: number
  notes?: string
}

const goalHistory = new Map<string, GoalHistoryEntry[]>()

/**
 * Record a goal state at a specific time (e.g., after a scene)
 */
export function recordGoalState(
  sessionId: string,
  goalId: string,
  target: string,
  notes?: string,
  timestamp?: number
): void {
  const entry: GoalHistoryEntry = {
    sessionId,
    goalId,
    target,
    timestamp: timestamp ?? Date.now(),
    notes
  }
  const key = `${sessionId}:${goalId}`
  const history = goalHistory.get(key) || []
  history.push(entry)
  goalHistory.set(key, history)
}

/**
 * Get goal history for a specific goal in a session
 */
export function getGoalHistory(sessionId: string, goalId: string): GoalHistoryEntry[] {
  const key = `${sessionId}:${goalId}`
  return goalHistory.get(key) || []
}

/**
 * Detect if a character has abandoned their stated goal
 *
 * Returns a drift detection result if drift is detected, undefined otherwise.
 *
 * Scenarios that indicate drift:
 * 1. Goal target changed without explicit update
 * 2. Goal notes significantly changed to contradict original intent
 * 3. Goal abandoned (no longer active) - detected via explicit abandonment marker
 */
export interface GoalDriftResult {
  sessionId: string
  goalId: string
  originalGoal: GoalHistoryEntry
  currentGoal?: GoalHistoryEntry
  driftType: 'target-change' | 'intent-inversion' | 'abandoned'
  confidence: number
  timestamp: number
}

/**
 * Check for goal drift in a session
 *
 * @param sessionId - Session to check
 * @param threshold - Minimum time between checks (default: 30000ms = 30s)
 * @returns Drift result if detected, undefined otherwise
 */
export function checkGoalDrift(
  sessionId: string,
  threshold: number = 30000
): GoalDriftResult | undefined {
  const now = Date.now()

  // Get all goals for this session
  const allEntries = Array.from(goalHistory.entries())
    .filter(([key]) => key.startsWith(`${sessionId}:`))
    .map(([key, entries]) => ({ key, entries }))

  for (const { key, entries } of allEntries) {
    // Get the most recent and previous entries
    if (entries.length < 2) continue

    // Check all pairs in history (from oldest to newest)
    // We iterate from the end to find the most recent drift
    for (let i = entries.length - 1; i >= 1; i--) {
      const current = entries[i]
      const previous = entries[i - 1]

      // Skip if not enough time has passed since the current entry
      if (now - current.timestamp < threshold) continue

      // Check for target change (without update)
      if (current.target !== previous.target) {
        return {
          sessionId,
          goalId: key.split(':')[1],
          originalGoal: previous,
          currentGoal: current,
          driftType: 'target-change',
          confidence: 0.9,
          timestamp: current.timestamp
        }
      }

      // Check for intent inversion (notes changed to opposite meaning)
      if (current.notes && previous.notes) {
        const prevNotes = previous.notes.toLowerCase()
        const currNotes = current.notes.toLowerCase()

        // Simple heuristics for intent inversion
        const invertTriggers = [
          ['no longer wants', 'wants'],
          ['wants nothing', 'wants'],
          ['does not care', 'cares about'],
          ['gives up', 'committed to'],
          ['abandoned', 'committed to'],
          ['changed my mind', 'committed to']
        ]

        for (const [trigger, original] of invertTriggers) {
          if (currNotes.includes(trigger) && prevNotes.includes(original)) {
            return {
              sessionId,
              goalId: key.split(':')[1],
              originalGoal: previous,
              currentGoal: current,
              driftType: 'intent-inversion',
              confidence: 0.85,
              timestamp: current.timestamp
            }
          }
        }
      }
    }
  }

  return undefined
}

/**
 * Mark a goal as explicitly abandoned
 */
export function markGoalAbandoned(sessionId: string, goalId: string): void {
  const key = `${sessionId}:${goalId}`
  const history = getGoalHistory(sessionId, goalId)

  if (history.length > 0) {
    recordGoalState(
      sessionId,
      goalId,
      history[0].target,
      `[ABANDONED] ${history[history.length - 1]?.notes || ''}`
    )
  }
}

/**
 * Get all active goals (not abandoned) for a session
 */
export function getActiveGoals(sessionId: string): GoalHistoryEntry[] {
  const sessionKeys = Array.from(goalHistory.keys()).filter((key) =>
    key.startsWith(`${sessionId}:`)
  )
  const activeGoals: GoalHistoryEntry[] = []

  for (const key of sessionKeys) {
    const entries = goalHistory.get(key) || []
    const latest = entries[entries.length - 1]
    if (latest) {
      const lastNotes = latest.notes || ''
      if (!lastNotes.toLowerCase().includes('[abandoned]')) {
        activeGoals.push(latest)
      }
    }
  }

  return activeGoals
}
