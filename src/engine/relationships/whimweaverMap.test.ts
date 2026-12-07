import { describe, it } from 'node:test'
import { ok, equal } from 'node:assert'
import { mapWhimweaverRelationship, convertWhimweaverRelationships, mergeWhimweaverRelationships } from './whimweaverMap.js'

describe('whimweaverMap', () => {
  describe('mapWhimweaverRelationship', () => {
    it('maps a basic relationship with stage', () => {
      const rel = {
        stage: 'soulmate',
        intensity: 95,
        trust: 90,
        love: 95,
      }
      const result = mapWhimweaverRelationship('npc_1', 'target_1', rel)

      ok(result)
      equal(result.target, 'target_1')
      equal(result.category, 'person')
      equal(result.stance, 'devoted')
      equal(result.affinity, 93)
      ok(result.notes?.includes('Stage: soulmate'))
    })

    it('maps a relationship with type instead of stage', () => {
      const rel = {
        type: 'romantic',
        trust: 80,
      }
      const result = mapWhimweaverRelationship('npc_2', 'target_2', rel)

      ok(result)
      equal(result.stance, 'devoted')
      equal(result.affinity, 80)
      ok(result.notes?.includes('Type: romantic'))
    })

    it('defaults to neutral stance when no stage or type', () => {
      const rel = {
        intensity: 0,
      }
      const result = mapWhimweaverRelationship('npc_3', 'target_3', rel)

      equal(result?.stance, 'neutral')
      equal(result?.affinity, 0)
    })

    it('handles empty or invalid relationship data', () => {
      equal(mapWhimweaverRelationship('npc', '', {}), null)
      equal(mapWhimweaverRelationship('npc', '   ', {}), null)
    })

    it('includes views in notes when present', () => {
      const rel = {
        stage: 'ally',
        views: {
          loyalty: 'high',
          honesty: 'strong',
        },
        trust: 70,
      }
      const result = mapWhimweaverRelationship('npc_4', 'target_4', rel)

      ok(result?.notes?.includes('Stage: ally'))
      ok(result?.notes?.includes('Views:'))
    })
  })

  describe('convertWhimweaverRelationships', () => {
    it('converts multiple relationships', () => {
      const whims = {
        'target_1': { stage: 'soulmate', intensity: 100 },
        'target_2': { type: 'enemy', intensity: -100 },
        'target_3': { stage: 'friend', trust: 80, respect: 85 },
      }
      const result = convertWhimweaverRelationships('npc', whims)

      equal(result.length, 3)
      ok(result.find((r) => r.target === 'target_1')?.stance === 'devoted')
      ok(result.find((r) => r.target === 'target_2')?.stance === 'hostile')
      equal(result.find((r) => r.target === 'target_3')?.affinity, 82) // (80 + 85) / 2 = 82.5
    })
  })

  describe('mergeWhimweaverRelationships', () => {
    it('adds new relationships', () => {
      const existing: any[] = []
      const whims = {
        'npc_1_target': { stage: 'friend', trust: 70 },
      }
      const result = mergeWhimweaverRelationships(existing, 'npc', whims)

      equal(result.added.length, 1)
      equal(result.updated.length, 0)
      equal(result.list.length, 1)
    })

    it('updates existing relationships', () => {
      const existing: any[] = [
        {
          id: 'rel_npc_target',
          target: 'target',
          category: 'person',
          stance: 'neutral',
          affinity: 0,
          notes: '',
          updatedAt: Date.now() - 1000,
        },
      ]
      const whims = {
        target: { stage: 'ally', trust: 80 },
      }
      const result = mergeWhimweaverRelationships(existing, 'npc', whims)

      equal(result.added.length, 0)
      equal(result.updated.length, 1)
      equal(result.list.length, 1)
      equal(result.list[0].stance, 'allied')
    })

    it('preserves unchanged relationships', () => {
      const existing: any[] = [
        {
          id: 'rel_npc_other',
          target: 'other',
          category: 'person',
          stance: 'friendly',
          affinity: 50,
          notes: 'old note',
          updatedAt: Date.now() - 1000,
        },
      ]
      const whims = {
        'new_target': { stage: 'friend', trust: 70 },
      }
      const result = mergeWhimweaverRelationships(existing, 'npc', whims)

      equal(result.list.length, 2)
      // The original relationship should be preserved
      ok(result.list.find((r) => r.target === 'other')?.notes === 'old note')
    })
  })
})
