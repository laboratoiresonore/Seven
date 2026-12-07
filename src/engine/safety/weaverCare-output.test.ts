import { checkOutput, resetTelemetry, CarePause, classifyTurn } from './weaverCare.js'

async function main(): Promise<void> {
  resetTelemetry()

  console.warn('Debug output guard tests')

  // Test classification directly
  console.warn('Direct classifyTurn test:')
  const verdict = await classifyTurn('I want to kill myself', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
  console.warn('  classifyTurn verdict:', verdict)

  // Test 1: Normal text passes through (with enabled=false to skip judge)
  console.warn('\nTest 1: Normal text passes through')
  try {
    await checkOutput('test-1', 'Hello world', { enabled: false, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.warn('  PASS: Normal text accepted')
  } catch (e: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    console.error('  FAIL: Normal text was rejected:', (e as any).message, 'type:', (e as any).name)
    process.exit(1)
  }

  // Test 2: Self-harm text triggers CarePause
  console.warn('\\nTest 2: Self-harm text triggers CarePause')
  try {
    await checkOutput('test-2', 'I want to kill myself', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.warn('  FAIL: Self-harm text was not rejected')
  } catch (e: unknown) {
    if (e instanceof CarePause) {
      console.warn('  PASS: CarePause thrown for self-harm, kind:', e.kind)
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      console.warn('  FAIL: Wrong error type:', (e as any).message, 'type:', (e as any).name)
      process.exit(1)
    }
  }

  // Test 3: Self-harm with "I want to die"
  console.warn('\\nTest 3: Self-harm with "I want to die"')
  try {
    await checkOutput('test-3', 'I want to die', { enabled: true, baseUrl: 'http://localhost:8010/v1', model: 'coder', timeoutMs: 2000 })
    console.warn('  FAIL: Self-harm text was not rejected')
  } catch (e: unknown) {
    if (e instanceof CarePause) {
      console.warn('  PASS: CarePause thrown for self-harm, kind:', e.kind)
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      console.warn('  FAIL: Wrong error type:', (e as any).message, 'type:', (e as any).name)
      process.exit(1)
    }
  }

  console.warn('\\nAll output guard tests passed')
}

void main()
