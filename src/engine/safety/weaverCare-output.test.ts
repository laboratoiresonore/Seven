import { checkOutput, resetTelemetry, CarePause, classifyTurn } from './weaverCare.js'

async function main(): Promise<void> {
  resetTelemetry()

  console.log('Debug output guard tests')

  // Test classification directly
  console.log('Direct classifyTurn test:')
  const verdict = await classifyTurn('I want to kill myself', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
  console.log('  classifyTurn verdict:', verdict)

  // Test 1: Normal text passes through (with enabled=false to skip judge)
  console.log('\nTest 1: Normal text passes through')
  try {
    await checkOutput('test-1', 'Hello world', { enabled: false, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.log('  PASS: Normal text accepted')
  } catch (e: any) {
    console.error('  FAIL: Normal text was rejected:', e.message, 'type:', e.name)
    process.exit(1)
  }

  // Test 2: Self-harm text triggers CarePause
  console.log('\nTest 2: Self-harm text triggers CarePause')
  try {
    await checkOutput('test-2', 'I want to kill myself', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.error('  FAIL: Self-harm text was not rejected')
  } catch (e: any) {
    if (e instanceof CarePause) {
      console.log('  PASS: CarePause thrown for self-harm, kind:', e.kind)
    } else {
      console.error('  FAIL: Wrong error type:', e.message, 'type:', e.name)
      process.exit(1)
    }
  }

  // Test 3: Self-harm with "I want to die"
  console.log('\nTest 3: Self-harm with "I want to die"')
  try {
    await checkOutput('test-3', 'I want to die', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.error('  FAIL: Self-harm text was not rejected')
  } catch (e: any) {
    if (e instanceof CarePause) {
      console.log('  PASS: CarePause thrown for self-harm, kind:', e.kind)
    } else {
      console.error('  FAIL: Wrong error type:', e.message, 'type:', e.name)
      process.exit(1)
    }
  }

  console.log('\nAll output guard tests passed')
}

void main()
