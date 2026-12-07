import { describe, it, expect } from 'node:test'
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

      expect(result).toMatchObject({
        target: 'target_1',
        category: 'person',
        stance: 'devoted',
        affinity: 93, // (90 + 95) / 2 = 92.5 rounded to 93
        notes: 'Stage: soulmate',
      })
    })

    it('maps a relationship with type instead of stage', () => {
      const rel = {
        type: 'romantic',
        trust: 80,
      }
      const result = mapWhimweaverRelationship('npc_2', 'target_2', rel)

      expect(result).toMatchObject({
        stance: 'devoted',
        affinity: 80,
        notes: 'Type: romantic',
      })
    })

    it('defaults to neutral stance when no stage or type', () => {
      const rel = {
        intensity: 0,
      }
      const result = mapWhimweaverRelationship('npc_3', 'target_3', rel)

      expect(result?.stance).toBe('neutral')
      expect(result?.affinity).toBe(0)
    })

    it('handles empty or invalid relationship data', () => {
      expect(mapWhimweaverRelationship('npc', '', {})).toBeNull()
      expect(mapWhimweaverRelationship('npc', '   ', {})).toBeNull()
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

      expect(result?.notes).toContain('Stage: ally')
      expect(result?.notes).toContain('Views:')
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

      expect(result.length).toBe(3)
      expect(result.find((r) => r.target === 'target_1')?.stance).toBe('devoted')
      expect(result.find((r) => r.target === 'target_2')?.stance).toBe('hostile')
      expect(result.find((r) => r.target === 'target_3')?.affinity).toBe(82) // (80 + 85) / 2 = 82.5
    })
  })

  describe('mergeWhimweaverRelationships', () => {
    it('adds new relationships', () => {
      const existing: any[] = []
      const whims = {
        'npc_1_target': { stage: 'friend', trust: 70 },
      }
      const result = mergeWhimweaverRelationships(existing, 'npc', whims)

      expect(result.added.length).toBe(1)
      expect(result.updated.length).toBe(0)
      expect(result.list.length).toBe(1)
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

      expect(result.added.length).toBe(0)
      expect(result.updated.length).toBe(1)
      expect(result.list.length).toBe(1)
      expect(result.list[0].stance).toBe('allied')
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

      expect(result.list.length).toBe(2)
      // The original relationship should be preserved
      expect(result.list.find((r) => r.target === 'other')?.notes).toBe('old note')
    })
  })
})
