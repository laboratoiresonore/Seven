/**
 * Tests for src/engine/install/linuxPaths.ts
 * Uses Node.js assert module (no test framework dependency).
 */

import assert from 'node:assert/strict'
import path from 'node:path'
import { resolveRuntimeDir, llamaServerDefaultRoot, judgeModelRoot } from './linuxPaths.js'

// Mock process.platform and process.env
const originalPlatform = process.platform
const originalEnv = { ...process.env }

function setupLinuxAppImage(): void {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  process.env = {
    ...originalEnv,
    APPIMAGE: '/run/media/steam/SteamDeck/Seven.AppImage',
    HOME: '/home/steam',
    XDG_DATA_HOME: '/run/media/steam/SteamDeck/.local/share',
  }
}

function setupLinuxPlain(): void {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  process.env = {
    ...originalEnv,
    HOME: '/home/user',
  }
}

function setupWindows(): void {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  process.env = {
    ...originalEnv,
    USERPROFILE: 'C:\\Users\\user',
  }
}

function restore(): void {
  Object.defineProperty(process, 'platform', { value: originalPlatform })
  process.env = originalEnv
}

console.log('=== linuxPaths tests ===\n')

// Test 1: AppImage platform with APPIMAGE env set
console.log('Test 1: Linux AppImage environment')
setupLinuxAppImage()
try {
  const result = resolveRuntimeDir('linux', process.env)
  assert.ok(result, 'Expected RuntimePaths object for AppImage')
  assert.strictEqual(result.isAppImage, true, 'Expected isAppImage to be true')
  // XDG_DATA_HOME is set, so dataDir should be XDG_DATA_HOME/Seven
  // On Windows, path.normalize converts / to \, so we compare normalized paths
  const expectedDataDir = path.normalize('/run/media/steam/SteamDeck/.local/share/Seven')
  assert.strictEqual(result.dataDir, expectedDataDir, 'Expected dataDir = XDG_DATA_HOME/Seven')
  assert.strictEqual(result.runtimeDir, path.join(result.dataDir, 'runtime'), 'Expected runtimeDir = dataDir/runtime')
  assert.strictEqual(result.defaultRoot, path.join(result.runtimeDir, 'llama-server'), 'Expected defaultRoot = runtimeDir/llama-server')
  console.log('Test 1 passed: Linux AppImage environment returns correct paths\n')
} finally {
  restore()
}

// Test 2: Plain Linux (no APPIMAGE env)
console.log('Test 2: Plain Linux environment (no APPIMAGE)')
setupLinuxPlain()
try {
  const result = resolveRuntimeDir('linux', process.env)
  assert.ok(result, 'Expected RuntimePaths object for plain Linux')
  assert.strictEqual(result.isAppImage, false, 'Expected isAppImage to be false for plain Linux')
  // On Windows, HOME is USERPROFILE with Windows paths, so normalize for comparison
  const home = process.env.HOME || process.env.USERPROFILE
  assert.ok(home && result.dataDir.includes('.local') && result.dataDir.includes('Seven'), 'Expected dataDir contains .local and Seven')
  assert.strictEqual(result.runtimeDir, path.join(result.dataDir, 'runtime'), 'Expected runtimeDir = dataDir/runtime')
  console.log('Test 2 passed: Plain Linux environment returns correct paths\n')
} finally {
  restore()
}

// Test 3: Windows platform should return null
console.log('Test 3: Windows platform (no change in behavior)')
setupWindows()
try {
  const result = resolveRuntimeDir('win32', process.env)
  assert.strictEqual(result, null, 'Expected null for Windows platform')
  console.log('Test 3 passed: Windows returns null (no behavior change)\n')
} finally {
  restore()
}

// Test 4: Custom data dir override (e.g., SD card on Steam Deck)
console.log('Test 4: Custom data dir override')
setupLinuxAppImage()
try {
  const customDir = path.normalize('/run/media/steam/SDCard/SevenData')
  const result = resolveRuntimeDir('linux', process.env, customDir)
  assert.ok(result, 'Expected RuntimePaths object with custom dir')
  assert.strictEqual(result.dataDir, customDir, 'Expected dataDir to be custom path')
  assert.strictEqual(result.runtimeDir, path.join(customDir, 'runtime'), 'Expected runtimeDir = customDir/runtime')
  console.log('Test 4 passed: Custom data dir override works\n')
} finally {
  restore()
}

// Test 5: llamaServerDefaultRoot returns valid path
console.log('Test 5: llamaServerDefaultRoot returns valid path')
setupLinuxPlain()
try {
  const result = llamaServerDefaultRoot()
  assert.ok(result.length > 0, 'Expected non-empty path')
  assert.ok(result.includes('llama-server'), 'Expected path to contain llama-server')
  console.log('Test 5 passed: llamaServerDefaultRoot returns valid path:', result, '\n')
} finally {
  restore()
}

// Test 6: judgeModelRoot returns valid path
console.log('Test 6: judgeModelRoot returns valid path')
setupLinuxPlain()
try {
  const result = judgeModelRoot()
  assert.ok(result.length > 0, 'Expected non-empty path')
  assert.ok(result.includes('judge-models'), 'Expected path to contain judge-models')
  console.log('Test 6 passed: judgeModelRoot returns valid path:', result, '\n')
} finally {
  restore()
}

// Test 7: judgeModelRoot with custom data dir
console.log('Test 7: judgeModelRoot with custom data dir')
setupLinuxAppImage()
try {
  const customDir = path.normalize('/run/media/steam/SDCard/SevenData')
  const result = judgeModelRoot(customDir)
  assert.ok(result.includes('judge-models'), 'Expected path to contain judge-models')
  assert.ok(result.startsWith(customDir), 'Expected path to start with custom dir')
  console.log('Test 7 passed: judgeModelRoot with custom dir:', result, '\n')
} finally {
  restore()
}

console.log('=== All tests passed ===')
