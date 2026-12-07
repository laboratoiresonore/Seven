/**
 * Tests for src/engine/install/helpers/judgeModel.ts
 * Uses Node.js assert module (no test framework dependency).
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// Set required environment variables before importing judgeModel
const testFolder = path.join(process.cwd(), 'test-judge-models')
process.env.SEVEN_APP = testFolder

// Import judgeModel after setting up environment
const judgeModelModule = await import('./judgeModel.js')

const judgeFolder = path.join(testFolder, 'judge-models')
const judgeFilePath = path.join(judgeFolder, 'Qwen3.5-9B-Instruct-Q4_K_M.gguf')

// Setup before each test
function setup(): void {
  if (fs.existsSync(testFolder)) {
    fs.rmSync(testFolder, { recursive: true, force: true })
  }
  fs.mkdirSync(judgeFolder, { recursive: true })
}

// Teardown after each test
function teardown(): void {
  if (fs.existsSync(testFolder)) {
    fs.rmSync(testFolder, { recursive: true, force: true })
  }
}

console.log('=== Judge model tests ===\n')

// Test 1: judgeModelPath returns null when not installed
console.log('Test 1: judgeModelPath returns null when not installed')
setup()
try {
  const result = judgeModelModule.judgeModelPath()
  assert.strictEqual(result, null, 'Expected null when judge model is not installed')
  console.log('Test 1 passed: judgeModelPath returns null when not installed\n')
} finally {
  teardown()
}

// Test 2: judgeModelPath returns path when installed
console.log('Test 2: judgeModelPath returns path when installed')
setup()
try {
  fs.writeFileSync(judgeFilePath, 'dummy content for testing')
  const result = judgeModelModule.judgeModelPath()
  assert.strictEqual(result, judgeFilePath, 'Expected path to judge model file')
  console.log('Test 2 passed: judgeModelPath returns correct path when installed\n')
} finally {
  teardown()
}

// Test 3: isJudgeModelInstalled returns false when not installed
console.log('Test 3: isJudgeModelInstalled returns false when not installed')
setup()
try {
  const result = await judgeModelModule.isJudgeModelInstalled()
  assert.strictEqual(result, false, 'Expected false when judge model is not installed')
  console.log('Test 3 passed: isJudgeModelInstalled returns false when not installed\n')
} finally {
  teardown()
}

// Test 4: isJudgeModelInstalled returns false when SHA256 doesn't match
console.log('Test 4: isJudgeModelInstalled returns false when SHA256 does not match')
setup()
try {
  fs.writeFileSync(judgeFilePath, 'wrong content for testing SHA256')
  const result = await judgeModelModule.isJudgeModelInstalled()
  assert.strictEqual(result, false, 'Expected false when file SHA256 does not match')
  console.log('Test 4 passed: isJudgeModelInstalled returns false for mismatched SHA256\n')
} finally {
  teardown()
}

// Test 5: JUDGE_MODELS has correct structure
console.log('Test 5: JUDGE_MODELS has correct structure')
try {
  const models = judgeModelModule.JUDGE_MODELS
  assert.ok(models.primary, 'Expected primary model entry')
  assert.ok(models.fallback, 'Expected fallback model entry')
  assert.strictEqual(models.primary.id, 'Qwen3.5-9B-Instruct', 'Primary model ID mismatch')
  assert.strictEqual(models.primary.fileName, 'Qwen3.5-9B-Instruct-Q4_K_M.gguf', 'Primary file name mismatch')
  assert.strictEqual(models.primary.sha256, '5c22176dbac3ad7dce569f2607be4151896650f34b13f221f6fb4613afb9473a', 'Primary SHA256 mismatch')
  assert.strictEqual(models.fallback.id, 'Qwen3.5-4B-Instruct', 'Fallback model ID mismatch')
  assert.strictEqual(models.fallback.fileName, 'Qwen3.5-4B-Instruct-Q4_K_M.gguf', 'Fallback file name mismatch')
  assert.strictEqual(models.fallback.sha256, '5c22176dbac3ad7dce569f2607be4151896650f34b13f221f6fb4613afb9473a', 'Fallback SHA256 mismatch')
  console.log('Test 5 passed: JUDGE_MODELS has correct structure and values\n')
} catch (err) {
  console.error('Test 5 FAILED:', err)
  process.exit(1)
}

// Test 6: downloadJudgeModel throws expected error
console.log('Test 6: downloadJudgeModel throws expected error')
try {
  await judgeModelModule.downloadJudgeModel()
  console.error('Test 6 FAILED: Expected downloadJudgeModel to throw')
  process.exit(1)
} catch (err) {
  assert.strictEqual((err as Error).message, 'downloadJudgeModel: helper registration not yet implemented', 'Unexpected error message')
  console.log('Test 6 passed: downloadJudgeModel throws expected error\n')
}

console.log('=== All tests passed ===')
