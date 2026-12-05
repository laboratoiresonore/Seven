import type { RelationshipEntry } from '@shared/relationships'
import { cleanAffinity, cleanCategory, cleanStance, toId } from '@shared/ids'
import { getRelationships, upsertRelationship } from '@shared/relationships'

/**
 * Whimweaver relationship stage mapping to Seven stance
 */
const WHIMWEAVER_STAGE_TO_STANCE: Record<string, string> = {
  stranger: 'neutral',
  acquaintance: 'neutral',
  friend: 'friendly',
  buddy: 'friendly',
  confidant: 'friendly',
  ally: 'allied',
  partner: 'allied',
  soulmate: 'devoted',
}

/**
 * Whimweaver relationship type mapping to Seven stance
 */
const WHIMWEAVER_TYPE_TO_STANCE: Record<string, string> = {
  romantic: 'devoted',
  love: 'devoted',
  friendly: 'friendly',
  supportive: 'friendly',
  neutral: 'neutral',
  rival: 'wary',
  enemy: 'hostile',
  hate: 'hostile',
}

/**
 * Whimweaver relationship properties from relationship data
 */
interface WhimweaverRelationship {
  type?: string
  stage?: string
  intensity?: number
  views?: Record<string, string>
  trust?: number
  respect?: number
  attraction?: number
  loyalty?: number
  love?: number
}

/**
 * Map whimweaver relationship to Seven relationship entry
 */
export function mapWhimweaverRelationship(
  npcId: string,
  targetId: string,
  rel: WhimweaverRelationship
): RelationshipEntry | null {
  if (!targetId || !targetId.trim()) return null

  // Determine stance from stage or type
  let stance = 'neutral'
  if (rel.stage && WHIMWEAVER_STAGE_TO_STANCE[rel.stage.toLowerCase()]) {
    stance = WHIMWEAVER_STAGE_TO_STANCE[rel.stage.toLowerCase()]
  } else if (rel.type && WHIMWEAVER_TYPE_TO_STANCE[rel.type.toLowerCase()]) {
    stance = WHIMWEAVER_TYPE_TO_STANCE[rel.type.toLowerCase()]
  }

  // Calculate affinity from intensity or combine relationship metrics
  let affinity: number | null = null
  if (typeof rel.intensity === 'number') {
    affinity = Math.round((rel.intensity / 100) * 100)
  } else {
    const scores: number[] = []
    if (typeof rel.trust === 'number') scores.push(rel.trust)
    if (typeof rel.respect === 'number') scores.push(rel.respect)
    if (typeof rel.loyalty === 'number') scores.push(rel.loyalty)
    if (typeof rel.love === 'number') scores.push(rel.love)
    if (scores.length > 0) {
      affinity = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    }
  }

  // Build notes from relationship data
  const notesParts: string[] = []
  if (rel.stage) notesParts.push(`Stage: ${rel.stage}`)
  if (rel.type) notesParts.push(`Type: ${rel.type}`)
  if (rel.views && Object.keys(rel.views).length > 0) {
    notesParts.push(`Views: ${Object.entries(rel.views).map(([k, v]) => `${k}=${v}`).join(', ')}`)
  }

  // Clean category based on target reference
  const category = cleanCategory('person')

  return {
    id: `rel_${toId(npcId)}_${toId(targetId)}`,
    target: targetId,
    category,
    role: rel.type ? rel.type : '',
    stance: cleanStance(stance, 'neutral'),
    affinity: cleanAffinity(affinity),
    notes: notesParts.join('; ') || '',
    updatedAt: Date.now(),
  }
}

/**
 * Convert whimweaver NPC relationship state to Seven relationships array
 */
export function convertWhimweaverRelationships(
  npcId: string,
  whimweaverRels: Record<string, WhimweaverRelationship>
): RelationshipEntry[] {
  const relationships: RelationshipEntry[] = []
  for (const [targetId, rel] of Object.entries(whimweaverRels)) {
    const entry = mapWhimweaverRelationship(npcId, targetId, rel)
    if (entry) relationships.push(entry)
  }
  return relationships
}

/**
 * Merge whimweaver relationships into existing Seven relationships list
 */
export function mergeWhimweaverRelationships(
  existing: RelationshipEntry[],
  npcId: string,
  whimweaverRels: Record<string, WhimweaverRelationship>
): { list: RelationshipEntry[]; added: RelationshipEntry[]; updated: RelationshipEntry[] } {
  const added: RelationshipEntry[] = []
  const updated: RelationshipEntry[] = []

  let result = [...existing]

  for (const [targetId, rel] of Object.entries(whimweaverRels)) {
    const entry = mapWhimweaverRelationship(npcId, targetId, rel)
    if (!entry) continue

    // Check if relationship exists
    const existingEntry = result.find((e) => e.target === targetId && e.category === entry.category)
    if (existingEntry) {
      // Update existing
      const upsertResult = upsertRelationship(result, entry)
      if (upsertResult.ok && upsertResult.entry && upsertResult.list) {
        result = upsertResult.list
        updated.push(upsertResult.entry)
      }
    } else {
      // Add new
      result = [...result, entry]
      added.push(entry)
    }
  }

  return { list: result, added, updated }
}
