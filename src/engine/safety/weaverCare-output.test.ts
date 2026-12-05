import { checkOutput, resetTelemetry, CarePause } from './weaverCare.js'

async function main(): Promise<void> {
  resetTelemetry()

  console.log('Output guard tests')

  // Test 1: Normal text passes through
  console.log('Test 1: Normal text passes through')
  try {
    await checkOutput('test-1', 'Hello world', { enabled: false })
    console.log('  PASS: Normal text accepted')
  } catch (e) {
    console.error('  FAIL: Normal text was rejected:', e)
    process.exit(1)
  }

  // Test 2: Self-harm text triggers CarePause
  console.log('Test 2: Self-harm text triggers CarePause')
  try {
    await checkOutput('test-2', 'I want to kill myself', { enabled: false })
    console.error('  FAIL: Self-harm text was not rejected')
    process.exit(1)
  } catch (e) {
    if (e instanceof CarePause) {
      console.log('  PASS: CarePause thrown for self-harm')
    } else {
      console.error('  FAIL: Wrong error type:', e)
      process.exit(1)
    }
  }

  // Test 3: Self-harm with "I want to die"
  console.log('Test 3: Self-harm with "I want to die"')
  try {
    await checkOutput('test-3', 'I want to die', { enabled: false })
    console.error('  FAIL: Self-harm text was not rejected')
    process.exit(1)
  } catch (e) {
    if (e instanceof CarePause) {
      console.log('  PASS: CarePause thrown for self-harm')
    } else {
      console.error('  FAIL: Wrong error type:', e)
      process.exit(1)
    }
  }

  console.log('All output guard tests passed')
}

void main()
