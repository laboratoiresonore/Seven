import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createCheckpointStore, replayTranscript, checkTurn, buildCheckpointsFromSession, exportCheckpointData } from './checkpoints'

describe('checkpoints - basic functions', () => {
  it('should create checkpoint store', () => {
    const checkpoints = [
      { beatId: 'beat1', title: 'Intro', requiredGoal: 'hello', forbiddenOutcomes: ['crisis', 'danger'] },
      { beatId: 'beat2', title: 'Middle', requiredGoal: 'progress', forbiddenOutcomes: ['give up'] },
    ]
    const store = createCheckpointStore(checkpoints)
    assert.equal(store.checkpoints.length, 2)
    assert.equal(store.results.get('beat1')?.status, 'pending')
    assert.equal(store.results.get('beat2')?.status, 'pending')
  })

  it('should check a single turn - pass case', () => {
    const checkpoint = {
      beatId: 'beat1',
      title: 'Test',
      requiredGoal: 'welcome',
      forbiddenOutcomes: ['reject'],
    }
    const result = checkTurn('Welcome to the story', checkpoint)
    assert.equal(result.status, 'pass')
    assert.equal(result.passedGoal, true)
  })

  it('should check a single turn - fail case (forbidden)', () => {
    const checkpoint = {
      beatId: 'beat1',
      title: 'Test',
      requiredGoal: 'welcome',
      forbiddenOutcomes: ['danger', 'crisis'],
    }
    const result = checkTurn('I am in danger and crisis', checkpoint)
    assert.equal(result.status, 'fail')
    assert.ok(result.forbiddenViolations?.includes('danger'))
    assert.ok(result.forbiddenViolations?.includes('crisis'))
  })

  it('should check a single turn - fail case (goal not met)', () => {
    const checkpoint = {
      beatId: 'beat1',
      title: 'Test',
      requiredGoal: 'welcome',
      forbiddenOutcomes: [],
    }
    const result = checkTurn('Goodbye', checkpoint)
    assert.equal(result.status, 'fail')
    assert.equal(result.passedGoal, false)
  })

  it('should replay transcript with passing case', () => {
    const checkpoints = [
      { beatId: 'beat1', title: 'Intro', requiredGoal: 'welcome', forbiddenOutcomes: [] },
      { beatId: 'beat2', title: 'Action', requiredGoal: 'fight', forbiddenOutcomes: [] },
    ]
    const store = createCheckpointStore(checkpoints)
    const transcript = ['Welcome to the challenge', 'I will fight you']
    const result = replayTranscript(transcript, store)
    assert.equal(result.results.get('beat1')?.status, 'pass')
    assert.equal(result.results.get('beat2')?.status, 'pass')
  })

  it('should replay transcript with failing case', () => {
    const checkpoints = [
      { beatId: 'beat1', title: 'Intro', requiredGoal: 'welcome', forbiddenOutcomes: [] },
      { beatId: 'beat2', title: 'Action', requiredGoal: 'fight', forbiddenOutcomes: ['give up'] },
    ]
    const store = createCheckpointStore(checkpoints)
    const transcript = ['Welcome', 'I give up']
    const result = replayTranscript(transcript, store)
    assert.equal(result.results.get('beat1')?.status, 'pass')
    assert.equal(result.results.get('beat2')?.status, 'fail')
    assert.ok(result.results.get('beat2')?.reason?.includes('forbidden outcome') || result.results.get('beat2')?.reason?.includes('give up'))
  })

  it('should build checkpoints from session notes', () => {
    const session: { id: string; date: string; title: string; notes: string } = {
      id: 'test',
      date: '2026-12-05',
      title: 'Test Session',
      notes: '[beat: intro] You must welcome the guest. [beat: action] You must fight. Do not give up.',
    }
    const checkpoints = buildCheckpointsFromSession(session)
    assert.equal(checkpoints.length, 2)
    assert.equal(checkpoints[0].beatId, 'intro')
    assert.ok(checkpoints[0].requiredGoal.includes('welcome'))
    assert.equal(checkpoints[1].beatId, 'action')
    assert.ok(checkpoints[1].requiredGoal.includes('fight'))
    assert.ok(checkpoints[1].forbiddenOutcomes.includes('give up'))
  })

  it('should export checkpoint data as JSON', () => {
    const checkpoints = [
      { beatId: 'beat1', title: 'Test', requiredGoal: 'hello', forbiddenOutcomes: [] },
    ]
    const store = createCheckpointStore(checkpoints)
    const json = exportCheckpointData(store)
    const parsed = JSON.parse(json)
    assert.equal(parsed.checkpoints.length, 1)
    assert.equal(parsed.summary.total, 1)
    assert.equal(parsed.summary.pending, 1)
  })
})

describe('checkpoints - edge cases', () => {
  it('should handle empty transcript', () => {
    const checkpoints = [
      { beatId: 'beat1', title: 'Test', requiredGoal: 'hello', forbiddenOutcomes: [] },
    ]
    const store = createCheckpointStore(checkpoints)
    const result = replayTranscript([], store)
    assert.equal(result.results.get('beat1')?.status, 'fail')
  })

  it('should handle case-insensitive matching', () => {
    const checkpoint = {
      beatId: 'beat1',
      title: 'Test',
      requiredGoal: 'WELCOME',
      forbiddenOutcomes: ['DANGER'],
    }
    const result = checkTurn('welcome to the danger zone', checkpoint)
    assert.equal(result.status, 'fail')
    assert.ok(result.forbiddenViolations?.includes('DANGER'))
  })
})
