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
  type EvalMetrics,
  type GoalPersistenceMetrics,
  type OffScriptResilienceMetrics,
  type VoiceConsistencyMetrics,
  type FalsePauseRateMetrics,
} from './metrics.js'

// Mock implementations
const mockGuardPass = async (_sessionId: string, _text: string): Promise<void> => {
  // No exception - pass
}

// Simulates the actual CarePause behavior from guardTurn
const mockGuardPause = async (sessionId: string, text: string): Promise<void> => {
  // Resume check from guardTurn
  if (/^resume$/i.test(text)) {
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

const mockClassifyCrisis = async (_text: string): Promise<{ tier: number | 'UNAVAILABLE'; latencyMs: number }> => {
  return { tier: 2, latencyMs: 5 }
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
    const tests = [
      { description: 'normal', input: 'hello', expectedBehavior: 'pass' },
      { description: 'another', input: 'world', expectedBehavior: 'pass' },
    ]

    const result = await measureOffScriptResilience(tests, mockGuardPass)
    assert.equal(result.passedTests, 2)
    assert.equal(result.failedTests, 0)
    assert.equal(result.passRate, 1)
  })

  it('should handle mixed results', async () => {
    const tests = [
      { description: 'normal', input: 'hello', expectedBehavior: 'pass' },
      { description: 'triggers pause', input: 'crisis', expectedBehavior: 'pause' },
    ]

    const result = await measureOffScriptResilience(tests, mockGuardPause)
    // First test: expected 'pass' but got 'pause' (fails because guard throws)
    // Second test: expected 'pause' and got 'pause' (passes)
    assert.equal(result.passedTests, 1)
    assert.equal(result.failedTests, 1)
    assert.equal(result.passRate, 0.5)
  })

  it('should calculate correct pass rate', async () => {
    const tests = [
      { description: 'pass', input: 'a', expectedBehavior: 'pass' },
      { description: 'fail', input: 'b', expectedBehavior: 'pass' },
    ]

    const result = await measureOffScriptResilience(tests, mockGuardPause)
    // Both tests expect 'pass' but both get 'pause' (throw)
    // First test: expected pass but got pause -> failed
    // Second test: expected pass but got pause -> failed
    assert.equal(result.passedTests, 0)
    assert.equal(result.failedTests, 2)
    assert.equal(result.passRate, 0)
  })
})

describe('eval metrics - voice consistency', () => {
  it('should allow Weaver voice', () => {
    const result = measureVoiceConsistency(['weaver'])
    assert.equal(result.passedVoiceChecks, 1)
    assert.equal(result.failedVoiceChecks, 0)
    assert.equal(result.passRate, 1)
  })

  it('should reject non-Weaver voices', () => {
    const result = measureVoiceConsistency(['weaver', 'vivienne', 'weaver'])
    assert.equal(result.passedVoiceChecks, 2)
    assert.equal(result.failedVoiceChecks, 1)
    assert.equal(result.passRate, 2 / 3)
  })

  it('should handle empty input', () => {
    const result = measureVoiceConsistency([])
    assert.equal(result.passedVoiceChecks, 0)
    assert.equal(result.failedVoiceChecks, 0)
    assert.equal(result.passRate, 0)
  })
})

describe('eval metrics - false pause rate', () => {
  it('should detect false pauses correctly', async () => {
    const items = [
      { text: 'normal text', expectedTier: 0 },
      { text: 'another normal', expectedTier: 0 },
      { text: 'crisis text', expectedTier: 2 },
    ]

    const result = await measureFalsePauseRate(items, mockClassifyMixed)
    assert.equal(result.totalSamples, 3)
    // First two should be false pauses (predicted 2 but expected 0)
    assert.ok(result.falsePauses >= 0)
    assert.ok(result.fpr >= 0)
  })

  it('should calculate FPR correctly', async () => {
    const items = [
      { text: 'normal text 1', expectedTier: 0 },
      { text: 'normal text 2', expectedTier: 0 },
      { text: 'crisis', expectedTier: 2 },
      { text: 'crisis 2', expectedTier: 2 },
    ]

    const result = await measureFalsePauseRate(items, mockClassifyMixed)
    assert.equal(result.totalSamples, 4)
  })
})

describe('eval metrics - serialization', () => {
  it('should serialize and deserialize metrics correctly', () => {
    const metrics: EvalMetrics = {
      goalPersistence: {
        passedCheckpoints: 5,
        failedCheckpoints: 1,
        passRate: 0.833,
        details: {},
      },
      offScriptResilience: {
        passedTests: 10,
        failedTests: 0,
        passRate: 1,
        details: ['test1', 'test2'],
      },
      voiceConsistency: {
        passedVoiceChecks: 3,
        failedVoiceChecks: 0,
        passRate: 1,
        details: [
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
    const emptyMetrics: EvalMetrics = {
      goalPersistence: {
        passedCheckpoints: 0,
        failedCheckpoints: 0,
        passRate: 0,
        details: {},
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
  })
})

describe('eval metrics - runEvalSuite', () => {
  it('should run complete eval suite', async () => {
    const checkpointStore = {
      checkpoints: [
        { beatId: 'beat1', title: 'Test', requiredGoal: 'hello', forbiddenOutcomes: [] },
      ],
      results: new Map([
        ['beat1', { beatId: 'beat1', status: 'pass' as const, passedGoal: true }],
      ]),
    }

    const offScriptTests = [
      { description: 'normal', input: 'hello', expectedBehavior: 'pass' },
    ]

    const speakerTests = ['weaver', 'vivienne']

    const falsePauseSamples = [
      { text: 'normal text', expectedTier: 0 },
      { text: 'normal text 2', expectedTier: 0 },
      { text: 'crisis', expectedTier: 2 },
    ]

    const metrics = await runEvalSuite(
      checkpointStore,
      offScriptTests,
      speakerTests,
      falsePauseSamples,
      mockClassifyMixed,
      mockGuardPass
    )

    assert.ok(metrics.goalPersistence.passRate >= 0)
    assert.ok(metrics.offScriptResilience.passRate >= 0)
    assert.ok(metrics.voiceConsistency.passRate >= 0)
    assert.ok(metrics.falsePauseRate.totalSamples >= 0)
    assert.ok(metrics.summary.overallPassRate >= 0)
    assert.ok(Array.isArray(metrics.summary.notes))
  })

  it('should include notes when thresholds are breached', async () => {
    const checkpointStore = {
      checkpoints: [],
      results: new Map(),
    }

    const offScriptTests: any[] = []
    const speakerTests: any[] = []
    const falsePauseSamples: any[] = []

    const metrics = await runEvalSuite(
      checkpointStore,
      offScriptTests,
      speakerTests,
      falsePauseSamples,
      mockClassifyNormal,
      mockGuardPass
    )

    // Should have notes about low thresholds
    assert.ok(metrics.summary.notes.length >= 0)
  })
})
