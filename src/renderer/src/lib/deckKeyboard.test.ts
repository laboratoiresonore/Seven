// Standalone test for deckKeyboard - no external test framework required
import { isSteamOS, registerTextInputFocus, initDeckKeyboard, clearFocusedElements, focusedElements } from './deckKeyboard'

// Mock document for tests
const mockDocument = {
  addEventListener: () => {},
  removeEventListener: () => {},
  body: { querySelectorAll: () => [] },
  activeElement: null,
} as any

globalThis.document = mockDocument

let passCount = 0
let failCount = 0

function assert(condition: boolean, msg: string) {
  if (condition) {
    passCount++
    console.log(`OK ${msg}`)
  } else {
    failCount++
    console.log(`FAIL ${msg}`)
  }
}

// Test 1: isSteamOS returns false when not on SteamOS
{
  const originalEnv = { ...process.env }
  delete (process.env as any).SteamDeck
  delete (process.env as any).SteamOS

  const result = isSteamOS()
  assert(result === false, 'isSteamOS returns false when not on SteamOS')

  // Restore env
  process.env = originalEnv
}

// Test 2: isSteamOS returns true when SteamDeck env is set
{
  (process.env as any).SteamDeck = '1'
  const result = isSteamOS()
  assert(result === true, 'isSteamOS returns true when SteamDeck=1')
  delete (process.env as any).SteamDeck
}

// Test 3: isSteamOS returns true when SteamOS env is set
{
  (process.env as any).SteamOS = '1'
  const result = isSteamOS()
  assert(result === true, 'isSteamOS returns true when SteamOS=1')
  delete (process.env as any).SteamOS
}

// Test 4: clearFocusedElements clears the set
{
  clearFocusedElements()
  assert(focusedElements.size === 0, 'clearFocusedElements clears the set')
}

// Test 5: registerTextInputFocus returns cleanup function
{
  const cleanup = registerTextInputFocus('test-input')
  assert(typeof cleanup === 'function', 'registerTextInputFocus returns cleanup function')
  cleanup()
}

// Test 6: initDeckKeyboard sets up event listener (no crash)
{
  try {
    initDeckKeyboard()
    // If we got here without crash, test passes
    assert(true, 'initDeckKeyboard does not crash')
  } catch (e) {
    failCount++
    console.log(`FAIL initDeckKeyboard crashed: ${e}`)
  }
}

console.log(`\nResults: ${passCount} passed, ${failCount} failed`)

if (failCount > 0) {
  process.exit(1)
}
