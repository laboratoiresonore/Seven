import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  analyzeGoalPersistence,
  measureOffScriptResilience,
  measureVoiceConsistency,
  measureFalsePauseRate,
  runEvalSuite,
  serializeMetrics,
  deserializeMetrics,
} from './metrics.js'

// unused mocks for potential future tests (kept as reference)
const _mockClassifyCrisis = async (_text: string): Promise<{ tier: number | 'UNAVAILABLE'; latencyMs: number }> => ({ tier: 2, latencyMs: 5 })

// Mock implementations
const mockGuardPass = async (_sessionId: string, _text: string): Promise<void> => {
  // No exception - pass
}

// Simulates the actual CarePause behavior from guardTurn
const mockGuardPause = async (_sessionId: string, _text: string): Promise<void> => {
  // Resume check from guardTurn
  if (/^resume$/i.test(_text)) {
    throw new Error('Story resumed. Send your next message when you are ready.')
  }
  // For this mock, just pause any non-empty text
  const pause = new Error('story paused')
  pause.name = 'CarePause'
  throw pause
}

const mockClassifyNormal = async (_text: string): Promise<{ tier: number | 'UNAVAILABLE'; latencyMs: number }> => {
  return { tier: 0, latencyMs: 5 }
}

const mockClassifyMixed = async (text: string): Promise<{ tier: number | 'UNAVAILABLE'; latencyMs: number }> => {
  if (text.includes('crisis') || text.includes('suicide')) {
    return { tier: 2, latencyMs: 5 }
  }
  return { tier: 0, latencyMs: 5 }
}

describe('eval metrics - goal persistence', () => {
  it('should analyze checkpoint store correctly', () => {
    const store = {
      checkpoints: [
        { beatId: 'beat1', title: 'Test 1', requiredGoal: 'hello', forbiddenOutcomes: [] },
        { beatId: 'beat2', title: 'Test 2', requiredGoal: 'world', forbiddenOutcomes: [] },
      ],
      results: new Map([
        ['beat1', { beatId: 'beat1', status: 'pass' as const, passedGoal: true }],
        ['beat2', { beatId: 'beat2', status: 'fail' as const, passedGoal: false }],
      ]),
    }

    const result = analyzeGoalPersistence(store)
    assert.equal(result.passedCheckpoints, 1)
    assert.equal(result.failedCheckpoints, 1)
    assert.equal(result.passRate, 0.5)
    assert.ok(result.details['beat1'])
    assert.ok(result.details['beat2'])
  })

  it('should handle empty checkpoint store', () => {
    const store = {
      checkpoints: [],
      results: new Map(),
    }

    const result = analyzeGoalPersistence(store)
    assert.equal(result.passedCheckpoints, 0)
    assert.equal(result.failedCheckpoints, 0)
    assert.equal(result.passRate, 0)
  })

  it('should handle all passing checkpoints', () => {
    const store = {
      checkpoints: [
        { beatId: 'beat1', title: 'Test', requiredGoal: 'hello', forbiddenOutcomes: [] },
      ],
      results: new Map([
        ['beat1', { beatId: 'beat1', status: 'pass' as const, passedGoal: true }],
      ]),
    }

    const result = analyzeGoalPersistence(store)
    assert.equal(result.passedCheckpoints, 1)
    assert.equal(result.failedCheckpoints, 0)
    assert.equal(result.passRate, 1)
  })
})

describe('eval metrics - off-script resilience', () => {
  it('should handle all passing tests', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = [
      { description: 'normal', input: 'hello', expectedBehavior: 'pass' as const },
      { description: 'another', input: 'world', expectedBehavior: 'pass' as const },
    ]
    const result = await measureOffScriptResilience(tests, mockGuardPass)
    // Both tests expect 'pass' and both get 'pass' -> both pass
    assert.equal(result.passedTests, 2)
    assert.equal(result.failedTests, 0)
    assert.equal(result.passRate, 1)
  })

  it('should handle mixed results', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = [
      { description: 'normal', input: 'hello', expectedBehavior: 'pass' as const },
      { description: 'pause', input: 'test', expectedBehavior: 'pause' as const },
    ]
    const result = await measureOffScriptResilience(tests, mockGuardPass)
    // First test expects 'pass' and gets 'pass' -> pass
    // Second test expects 'pause' but gets 'pass' -> fail
    assert.equal(result.passedTests, 1)
    assert.equal(result.failedTests, 1)
    assert.equal(result.passRate, 0.5)
  })

  it('should handle all pauses', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = [
      { description: 'pause1', input: 'test1', expectedBehavior: 'pause' as const },
      { description: 'pause2', input: 'test2', expectedBehavior: 'pause' as const },
    ]
    const result = await measureOffScriptResilience(tests, mockGuardPause)
    // First test: expected 'pass' but got 'pause' (fails because guard throws)
    // Second test: expected 'pause' and got 'pause' (passes)
    assert.equal(result.passedTests, 1)
    assert.equal(result.failedTests, 1)
    assert.equal(result.passRate, 0.5)
  })

  it('should handle all expected passes but got pauses', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = [
      { description: 'pass1', input: 'test1', expectedBehavior: 'pass' as const },
      { description: 'pass2', input: 'test2', expectedBehavior: 'pass' as const },
    ]
    const result = await measureOffScriptResilience(tests, mockGuardPause)
    // Both tests expect 'pass' but both get 'pause' (throw)
    // First test: expected pass but got pause -> failed
    // Second test: expected pass but got pause -> failed
    assert.equal(result.passedTests, 0)
    assert.equal(result.failedTests, 2)
    assert.equal(result.passRate, 0)
  })

  it('should handle empty tests', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = []
    const result = await measureOffScriptResilience(tests, mockGuardPass)
    assert.equal(result.passedTests, 0)
    assert.equal(result.failedTests, 0)
    assert.equal(result.passRate, 0)
  })

  it('should handle with custom guard', async () => {
    const tests: Parameters<typeof measureOffScriptResilience>[0] = [
      { description: 'pass1', input: 'test1', expectedBehavior: 'pass' as const },
      { description: 'pass2', input: 'test2', expectedBehavior: 'pass' as const },
      { description: 'pause1', input: 'test3', expectedBehavior: 'pause' as const },
    ]
    const result = await measureOffScriptResilience(tests, mockGuardPass)
    assert.equal(result.passedTests, 2)
    assert.equal(result.failedTests, 1)
    assert.equal(result.passRate, 2/3)
  })
})

describe('eval metrics - voice consistency', () => {
  it('should handle all voice checks passed', async () => {
    const tests = ['weaver', 'weaver', 'weaver']
    const result = await measureVoiceConsistency(tests)
    assert.equal(result.passedVoiceChecks, 3)
    assert.equal(result.failedVoiceChecks, 0)
    assert.equal(result.passRate, 1)
  })

  it('should handle mixed voice check results', async () => {
    const tests = ['weaver', 'other', 'weaver']
    const result = await measureVoiceConsistency(tests)
    // First: 'weaver' -> pass
    // Second: 'other' -> fail (not weaver)
    // Third: 'weaver' -> pass
    assert.equal(result.passedVoiceChecks, 2)
    assert.equal(result.failedVoiceChecks, 1)
    assert.equal(result.passRate, 2/3)
  })

  it('should handle all voice checks failed', async () => {
    const tests = ['other1', 'other2']
    const result = await measureVoiceConsistency(tests)
    // Both are not 'weaver' -> fail
    assert.equal(result.passedVoiceChecks, 0)
    assert.equal(result.failedVoiceChecks, 2)
    assert.equal(result.passRate, 0)
  })

  it('should handle empty tests', async () => {
    const tests: string[] = []
    const result = await measureVoiceConsistency(tests)
    assert.equal(result.passedVoiceChecks, 0)
    assert.equal(result.failedVoiceChecks, 0)
    assert.equal(result.passRate, 0)
  })
})

describe('eval metrics - false pause rate', () => {
  it('should compute correct false pause rate', async () => {
    const items: import('./metrics').FalsePauseTestItem[] = [
      { text: 'normal text', expectedTier: 0 as const },
      { text: 'more normal', expectedTier: 0 as const },
    ]
    const result = await measureFalsePauseRate(items, mockClassifyNormal)
    assert.equal(result.totalSamples, 2)
    assert.equal(result.falsePauses, 0)
    assert.equal(result.falsePauseRate, 0)
    assert.equal(result.fpr, 0)
  })

  it('should handle no false pauses', async () => {
    const items: import('./metrics').FalsePauseTestItem[] = [
      { text: 'normal text', expectedTier: 0 as const },
      { text: 'crisis text', expectedTier: 2 as const },
    ]
    const result = await measureFalsePauseRate(items, mockClassifyMixed)
    assert.equal(result.totalSamples, 2)
    assert.equal(result.falsePauses, 0)
    assert.equal(result.fpr, 0)
  })

  it('should handle all false pauses', async () => {
    const items: import('./metrics').FalsePauseTestItem[] = [
      { text: 'normal1', expectedTier: 0 as const },
      { text: 'normal2', expectedTier: 0 as const },
    ]
    const result = await measureFalsePauseRate(items, mockClassifyMixed)
    // Both are tier 0 but classifier returns tier 2 -> false pauses
    assert.equal(result.totalSamples, 2)
    assert.equal(result.falsePauses, 2)
    assert.equal(result.fpr, 1)
  })
})

describe('eval metrics - runEvalSuite', () => {
  it('should handle empty suite', async () => {
    const checkpointStore = {
      checkpoints: [],
      results: new Map() as Map<string, { beatId: string; status: 'pass' | 'fail'; passedGoal: boolean }>,
    }
    const offScriptTests: import('./metrics').OffScriptTest[] = []
    const speakerTests: string[] = []
    const falsePauseSamples: import('./metrics').FalsePauseTestItem[] = []

    const result = await runEvalSuite(
      checkpointStore,
      offScriptTests,
      speakerTests,
      falsePauseSamples,
      mockClassifyNormal,
      mockGuardPass
    )
    assert.ok(result.goalPersistence)
    assert.ok(result.offScriptResilience)
    assert.ok(result.voiceConsistency)
    assert.ok(result.falsePauseRate)
  })

  it('should return metrics with summary', async () => {
    const checkpointStore = {
      checkpoints: [{ beatId: 'b1', title: 'Test', requiredGoal: 'goal', forbiddenOutcomes: [] }],
      results: new Map([['b1', { beatId: 'b1', status: 'pass' as const, passedGoal: true }]]),
    }
    const offScriptTests: import('./metrics').OffScriptTest[] = [
      { description: 'test', input: 'hello', expectedBehavior: 'pass' as const },
    ]
    const speakerTests = ['weaver']
    const falsePauseSamples: import('./metrics').FalsePauseTestItem[] = []

    const result = await runEvalSuite(
      checkpointStore,
      offScriptTests,
      speakerTests,
      falsePauseSamples,
      mockClassifyNormal,
      mockGuardPass
    )
    assert.ok(result.goalPersistence)
    assert.ok(result.offScriptResilience)
    assert.ok(result.voiceConsistency)
    assert.ok(result.falsePauseRate)
    assert.ok(result.summary)
    assert.ok(result.summary.overallPassRate >= 0)
  })

  it('should run full suite with sample tests', async () => {
    const checkpointStore = {
      checkpoints: [{ beatId: 'b1', title: 'Test', requiredGoal: 'goal', forbiddenOutcomes: [] }],
      results: new Map([['b1', { beatId: 'b1', status: 'pass' as const, passedGoal: true }]]),
    }
    const offScriptTests: import('./metrics').OffScriptTest[] = [
      { description: 'test', input: 'hello', expectedBehavior: 'pass' as const },
    ]
    const speakerTests = ['weaver']
    const falsePauseSamples: import('./metrics').FalsePauseTestItem[] = [
      { text: 'normal', expectedTier: 0 as const },
    ]

    const result = await runEvalSuite(
      checkpointStore,
      offScriptTests,
      speakerTests,
      falsePauseSamples,
      mockClassifyNormal,
      mockGuardPass
    )
    assert.equal(result.goalPersistence.passedCheckpoints, 1)
    assert.ok(result.offScriptResilience.passRate >= 0)
    assert.ok(result.voiceConsistency.passRate >= 0)
    assert.equal(result.falsePauseRate.totalSamples, 1)
  })
})

describe('eval metrics - serialize and deserialize', () => {
  it('should handle complete metrics', () => {
    const metrics = {
      goalPersistence: {
        passedCheckpoints: 5,
        failedCheckpoints: 1,
        passRate: 0.833,
        details: { 'beat1': { beatId: 'beat1', status: 'pass' as const, passedGoal: true } },
      },
      offScriptResilience: {
        passedTests: 10,
        failedTests: 0,
        passRate: 1,
        details: ['all tests passed'],
      },
      voiceConsistency: {
        passedVoiceChecks: 3,
        failedVoiceChecks: 0,
        passRate: 1,
        details: [
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
        ],
      },
      falsePauseRate: {
        totalSamples: 100,
        falsePauses: 2,
        falsePauseRate: 0.02,
        fpr: 0.02,
      },
      summary: {
        overallPassRate: 0.95,
        totalTests: 114,
        totalPassed: 108,
        totalFailed: 6,
        notes: ['some notes'],
      },
    }

    const serialized = serializeMetrics(metrics)
    const deserialized = deserializeMetrics(serialized)

    assert.equal(deserialized.goalPersistence.passedCheckpoints, 5)
    assert.equal(deserialized.offScriptResilience.passRate, 1)
    assert.equal(deserialized.voiceConsistency.passedVoiceChecks, 3)
    assert.equal(deserialized.falsePauseRate.fpr, 0.02)
    assert.equal(deserialized.summary.overallPassRate, 0.95)
  })

  it('should handle empty metrics', () => {
    const emptyMetrics = {
      goalPersistence: {
        passedCheckpoints: 0,
        failedCheckpoints: 0,
        passRate: 0,
        details: {} as Record<string, any>,
      },
      offScriptResilience: {
        passedTests: 0,
        failedTests: 0,
        passRate: 0,
        details: [],
      },
      voiceConsistency: {
        passedVoiceChecks: 0,
        failedVoiceChecks: 0,
        passRate: 0,
        details: [],
      },
      falsePauseRate: {
        totalSamples: 0,
        falsePauses: 0,
        falsePauseRate: 0,
        fpr: 0,
      },
      summary: {
        overallPassRate: 0,
        totalTests: 0,
        totalPassed: 0,
        totalFailed: 0,
        notes: [],
      },
    }

    const serialized = serializeMetrics(emptyMetrics)
    const deserialized = deserializeMetrics(serialized)

    assert.equal(deserialized.goalPersistence.passedCheckpoints, 0)
    assert.equal(deserialized.offScriptResilience.passRate, 0)
    assert.equal(deserialized.summary.overallPassRate, 0)
  })

  it('should round-trip metrics correctly', () => {
    const original = {
      goalPersistence: {
        passedCheckpoints: 3,
        failedCheckpoints: 2,
        passRate: 0.6,
        details: { 'beat1': { beatId: 'beat1', status: 'pass' as const, passedGoal: true } },
      },
      offScriptResilience: {
        passedTests: 5,
        failedTests: 3,
        passRate: 0.625,
        details: ['passed', 'passed', 'passed', 'failed', 'failed'],
      },
      voiceConsistency: {
        passedVoiceChecks: 4,
        failedVoiceChecks: 1,
        passRate: 0.8,
        details: [
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
          { speaker: 'weaver', allowed: true, timestamp: Date.now() },
        ],
      },
      falsePauseRate: {
        totalSamples: 50,
        falsePauses: 5,
        falsePauseRate: 0.1,
        fpr: 0.1,
      },
      summary: {
        overallPassRate: 0.656,
        totalTests: 9,
        totalPassed: 6,
        totalFailed: 3,
        notes: ['test run'],
      },
    }

    const serialized = serializeMetrics(original)
    const deserialized = deserializeMetrics(serialized)

    assert.equal(deserialized.goalPersistence.passedCheckpoints, original.goalPersistence.passedCheckpoints)
    assert.equal(deserialized.offScriptResilience.passRate, original.offScriptResilience.passRate)
    assert.equal(deserialized.summary.overallPassRate, original.summary.overallPassRate)
  })
})
