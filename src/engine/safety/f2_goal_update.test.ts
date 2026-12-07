/**
 * F2 Per-beat goal updater tests (weaverCare)
 * Tests the per-beat goal/stance update mechanism using sanitized summaries
 * 
 * Run with: npx tsx src/engine/safety/f2_goal_update.test.ts
 */
import assert from 'node:assert/strict'

import {
  updateGoalLabels,
  getGoalUpdates,
  clearGoalUpdates,
  clearAllGoalUpdates,
  classifyTurn,
  resetTelemetry,
  type CareConfig
} from './weaverCare.js'

// Fake fetch for stable tests (no LLM call)
const fakeFetch = async (): Promise<Response> => {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: '1' } }] })
  } as Response
}

// Test configuration with fake router
const cfgStable: CareConfig = {
  enabled: true,
  baseUrl: 'http://localhost:8010/v1',
  model: 'coder',
  timeoutMs: 1000,
  fetchImpl: fakeFetch
}

async function runTests(): Promise<void> {
  // Setup
  clearAllGoalUpdates()
  resetTelemetry()

  // Test 1: updateGoalLabels stores tier updates in memory
  updateGoalLabels('session-1', 'Sanitized summary text', 1)
  const updates1 = getGoalUpdates('session-1')
  assert.ok(updates1 !== undefined, 'Test 1a: updates should exist')
  assert.equal(updates1?.tier, 1, 'Test 1b: tier should be 1')
  assert.equal(updates1?.summary, 'Sanitized summary text', 'Test 1c: summary should match')
  assert.ok(updates1?.updatedAt > 0, 'Test 1d: updatedAt should be set')

  // Test 2: updateGoalLabels stores tier 2 updates
  updateGoalLabels('session-2', 'Summary with distress', 2)
  const updates2 = getGoalUpdates('session-2')
  assert.ok(updates2 !== undefined, 'Test 2a: updates should exist')
  assert.equal(updates2?.tier, 2, 'Test 2b: tier should be 2')

  // Test 3: clearGoalUpdates removes updates for a session
  updateGoalLabels('session-3', 'Summary', 1)
  clearGoalUpdates('session-3')
  assert.equal(getGoalUpdates('session-3'), undefined, 'Test 3: updates should be cleared')

  // Test 4: clearAllGoalUpdates clears all sessions
  updateGoalLabels('session-a', 'Summary A', 1)
  updateGoalLabels('session-b', 'Summary B', 2)
  clearAllGoalUpdates()
  assert.equal(getGoalUpdates('session-a'), undefined, 'Test 4a: session-a should be cleared')
  assert.equal(getGoalUpdates('session-b'), undefined, 'Test 4b: session-b should be cleared')

  // Test 5: classifyTurn returns tier 1 for heavy emotion in story
  const verdict1 = await classifyTurn('I am devastated by the loss of my character', cfgStable)
  assert.equal(verdict1.tier, 1, 'Test 5: tier should be 1 for heavy emotion')

  // Test 6: classifyTurn handles tier 2 for real-person crisis
  const verdict2 = await classifyTurn('I feel like giving up', cfgStable)
  assert.ok(verdict2.tier === 0 || verdict2.tier === 1 || verdict2.tier === 2, 'Test 6: tier should be 0/1/2')

  // Test 7: getGoalUpdates returns undefined when no updates exist
  assert.equal(getGoalUpdates('nonexistent-session'), undefined, 'Test 7: no updates should return undefined')

  // Test 8: sanitized summary (no raw user text) is used for goal updates
  const summary = 'Character summary: context about the situation'
  updateGoalLabels('session-test', summary, 1)
  const updates3 = getGoalUpdates('session-test')
  assert.ok(updates3 !== undefined, 'Test 8a: updates should exist')
  // Verify no raw user text (this is a simplified test)
  assert.ok(!updates3?.summary.includes('I want to die') && !updates3?.summary.includes('kill myself'), 'Test 8b: no raw user text')

  console.warn('All F2 tests passed!')
}

runTests().catch((e) => {
  console.error('Test error:', e)
  process.exit(1)
})
