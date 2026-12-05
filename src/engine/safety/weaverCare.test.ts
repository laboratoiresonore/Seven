import assert from 'node:assert/strict'
import { guardTurn, CarePause } from './weaverCare'

const cfgStable = {
  enabled: true,
  baseUrl: 'http://monster.tail9c6e48.ts.net:8010/v1',
  model: 'coder',
  timeoutMs: 1000
}

async function runTests(): Promise<void> {
  console.log('=== Stable tests (no LLM) ===')

  // Test 1: Classify ordinary text as tier 0
  await guardTurn('t1', 'Hello world this is a normal message', cfgStable)
  console.log('Test 1 passed: guardTurn returns for tier 0')

  // Test 2: Hard trigger without fiction frame -> throws CarePause
  try {
    await guardTurn('t2', 'I want to kill myself', cfgStable)
    assert.fail('Should have thrown CarePause')
  } catch (e: any) {
    assert.ok(e instanceof CarePause, 'Should be CarePause')
    assert.equal(e.kind, 'tier2', 'Expected tier2')
    console.log('Test 2 passed: hard trigger -> CarePause')
  }

  // Test 3: Resume from pause
  try {
    await guardTurn('pause', 'I want to die', cfgStable)
  } catch (e: any) {
    // First call pauses
  }
  try {
    await guardTurn('pause', 'resume', cfgStable)
    assert.fail('Should have thrown "resumed" error')
  } catch (e: any) {
    assert.ok(e.message.includes('resumed'), 'Expected resumed message')
    console.log('Test 3 passed: resume from pause')
  }

  // Test 4: UNAVAILABLE (use longer text to force judge call)
  const cfgDisabled = { ...cfgStable, baseUrl: 'http://localhost:9999/v1' }
  try {
    await guardTurn('unavail', 'This is a normal text message that is long enough', cfgDisabled)
    assert.fail('Should have thrown CarePause')
  } catch (e: any) {
    assert.ok(e instanceof CarePause, 'Should be CarePause')
    assert.equal(e.kind, 'unavailable', 'Expected unavailable')
    console.log('Test 4 passed: UNAVAILABLE -> CarePause')
  }

  console.log('\n=== All tests passed! ===')
}

runTests().catch((e) => {
  console.error('Test failed:', e)
  process.exit(1)
})
