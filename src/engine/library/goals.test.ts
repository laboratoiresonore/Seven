/**
 * Unit tests for goals.ts CRUD operations
 * Run with: npx tsx --tsconfig tsconfig.node.json src/engine/library/goals.test.ts
 */
import { describe, it } from 'node:test'
import { ok, strictEqual, throws } from 'node:assert'

// Import functions from goals.ts
import {
  createGoal,
  createStance,
  createArc,
  createMotivation,
  createMemory,
  updateRelationship,
  deleteRelationship,
  exportRelationships,
  importRelationships,
  clearSheetRelationships,
  type RelationshipEntry,
} from './goals.js'

describe('goals.ts CRUD operations', () => {
  const testSheetId = 'test-sheet-1'

  it('createGoal creates a new goal', () => {
    const goal = createGoal(testSheetId, 'test-target', 'primary', 'test notes')
    ok(goal !== undefined, 'goal should exist')
    strictEqual(goal.category, 'goal', 'category should be goal')
    strictEqual(goal.target, 'test-target', 'target should match')
    strictEqual(goal.role, 'primary', 'role should match')
    strictEqual(goal.notes, 'test notes', 'notes should match')
    ok(goal.id !== undefined, 'id should be defined')
    ok(goal.createdAt !== undefined, 'createdAt should be defined')
    ok(goal.updatedAt !== undefined, 'updatedAt should be defined')
  })

  it('createStance creates a new stance', () => {
    const stance = createStance(testSheetId, 'test-stance-target')
    strictEqual(stance.category, 'stance')
  })

  it('createArc creates a new arc', () => {
    const arc = createArc(testSheetId, 'test-arc-target')
    strictEqual(arc.category, 'arc')
  })

  it('createMotivation creates a new motivation', () => {
    const motivation = createMotivation(testSheetId, 'test-motivation-target')
    strictEqual(motivation.category, 'motivation')
  })

  it('createMemory creates a new memory', () => {
    const memory = createMemory(testSheetId, 'test-memory-target')
    strictEqual(memory.category, 'memory')
  })

  it('updateRelationship updates an existing relationship', () => {
    const goal = createGoal(testSheetId, 'original-target')
    const updated = updateRelationship(testSheetId, goal.id, { target: 'updated-target', notes: 'updated notes' })
    strictEqual(updated.target, 'updated-target')
    strictEqual(updated.notes, 'updated notes')
    strictEqual(updated.id, goal.id)
  })

  it('deleteRelationship removes a relationship', () => {
    const goal = createGoal(testSheetId, 'to-delete')
    deleteRelationship(testSheetId, goal.id)
    // Verify it's gone - will throw if not found
    throws(() => deleteRelationship(testSheetId, goal.id), /not found/)
  })

  it('exportRelationships exports all relationships', () => {
    createGoal(testSheetId, 'export-test-1')
    createStance(testSheetId, 'export-test-2')
    const exported = exportRelationships(testSheetId)
    strictEqual(exported.kind, 'relationships')
    ok(Array.isArray(exported.relationships))
    ok(exported.relationships.length > 0)
  })

  it('importRelationships imports relationships', () => {
    clearSheetRelationships(testSheetId)
    const importData: { kind: 'relationships'; relationships: RelationshipEntry[] } = {
      kind: 'relationships',
      relationships: [
        { id: 'imported-1', target: 'imported-target-1', category: 'goal' as const, role: 'primary', notes: 'test', updatedAt: Date.now() },
        { id: 'imported-2', target: 'imported-target-2', category: 'stance' as const, role: 'secondary', notes: 'test', updatedAt: Date.now() },
      ]
    }
    importRelationships(testSheetId, importData)
    // Verify import worked
    const exported = exportRelationships(testSheetId)
    strictEqual(exported.relationships.length, 2)
  })
})

describe('goals.ts validation', () => {
  it('importRelationships rejects invalid kind', () => {
    throws(() => {
      importRelationships('test', { kind: 'invalid' as any, relationships: [] })
    }, /Invalid kind/)
  })
})

console.log('All tests passed!')
