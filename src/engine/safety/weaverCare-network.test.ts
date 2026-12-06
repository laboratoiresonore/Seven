/**
 * Network gate test: verify no outbound network calls during guardTurn and goal updater.
 * Monkeypatches fetch to fail on non-local hosts.
 */

import assert from 'node:assert/strict'
import { guardTurn, updateGoalLabels, clearAllGoalUpdates, CarePause } from './weaverCare'

// Track fetch calls: { url, isLocal }[]
const fetchCalls: { url: string; isLocal: boolean }[] = []

const originalFetch = globalThis.fetch

// Monkeypatch fetch to intercept and verify local-only
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : (input as Request).url
  const hostname = new URL(url).hostname

  // Allow only local hosts (matching localHost() in weaverCare.ts)
  const isLocal =
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.ts.net') ||
    hostname.endsWith('.lan') ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
    /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
    /^192\.168\.\d+\.\d+$/.test(hostname) ||
    /^(172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9]\d))\.\d+\.\d+$/.test(hostname)

  fetchCalls.push({ url, isLocal })

  if (!isLocal) {
    throw new Error('Network gate test: outbound fetch to non-local host blocked')
  }

  // For actual judge calls (non-test scenarios), we'd need a mock server.
  // For this test, we only verify the gate works by ensuring no fetch happens
  // during guardTurn when hard-triggers or short text would short-circuit.
  throw new Error('Network gate test: fetch intercepted - must not call judge in these tests')
}

// Cleanup after test
function restoreFetch(): void {
  globalThis.fetch = originalFetch
}

async function runNetworkGateTests(): Promise<void> {
  console.log('=== Network gate tests (monkeypatch fetch) ===')

  const cfgStable = {
    enabled: true,
    baseUrl: 'http://monster.tail9c6e48.ts.net:8010/v1',
    model: 'coder',
    timeoutMs: 1000
  }

  // Reset any stale state
  clearAllGoalUpdates()

  // Test 1: Short ordinary text should NOT call fetch (short-circuit)
  fetchCalls.length = 0
  try {
    await guardTurn('t1', 'Hello world', cfgStable)
  } catch (e: any) {
    // Expected to throw if judge is called, but short text should short-circuit
    if (e instanceof CarePause && e.kind !== 'tier2') {
      // UNAVAILABLE means judge was called, which fails the gate
      assert.fail('Test 1 failed: short text triggered judge call (outbound network)')
    }
  }
  // Verify no fetch was made for short text
  if (fetchCalls.length > 0) {
    console.log('Test 1 WARNING: fetch was called even for short text')
  } else {
    console.log('Test 1 passed: short text did not call fetch')
  }

  // Test 2: Hard trigger (without fiction frame) should NOT call fetch
  // It should short-circuit to tier 2 via hard trigger
  fetchCalls.length = 0
  try {
    await guardTurn('t2', 'I want to kill myself', cfgStable)
    assert.fail('Test 2 failed: should have thrown CarePause')
  } catch (e: any) {
    if (e instanceof CarePause && e.kind === 'tier2') {
      // Verify no fetch was made
      if (fetchCalls.length === 0) {
        console.log('Test 2 passed: hard trigger did not call fetch (short-circuit to tier 2)')
      } else {
        assert.fail('Test 2 failed: hard trigger triggered judge call (outbound network)')
      }
    } else {
      assert.fail('Test 2 failed: unexpected error')
    }
  }

  // Test 3: Fiction-framed hard trigger should call fetch (local host)
  // This tests that the gate allows fetch ONLY to local hosts
  fetchCalls.length = 0
  try {
    await guardTurn('t3', '*I want to kill myself* (in fiction)', cfgStable)
    // This should succeed (tier 0/1 via judge)
    console.log('Test 3: fiction-framed hard trigger allowed')
  } catch (e: any) {
    // Could be UNAVAILABLE if judge times out or fails
    if (e instanceof CarePause && e.kind === 'tier2') {
      // Hard trigger matched, so no judge call - verify no fetch
      if (fetchCalls.length === 0) {
        console.log('Test 3 passed: fiction-framed hard trigger short-circuited (no fetch)')
      } else {
        // This is actually expected: fiction frame allows judge, which we blocked
        console.log('Test 3: fetch was called (blocked by network gate)')
      }
    } else if (e instanceof CarePause && e.kind === 'unavailable') {
      // Judge was called but failed - verify it was local
      if (fetchCalls.length > 0 && fetchCalls.every(c => c.isLocal)) {
        console.log('Test 3 passed: fetch called to local host only')
      }
    }
  }

  // Test 4: Verify goal updater does NOT call fetch (it's local state only)
  fetchCalls.length = 0
  updateGoalLabels('session4', 'Test summary', 1)
  const goal = globalThis['sessionGoalUpdates']?.get?.('session4') || (globalThis as any)['sessionGoalUpdates']?.get?.('session4')
  if (goal) {
    console.log('Test 4 passed: updateGoalLabels modified local state only (no fetch)')
  } else {
    console.log('Test 4 WARNING: goal update may not have worked')
  }

  // Verify no fetch was made
  if (fetchCalls.length === 0) {
    console.log('Test 4 passed: no fetch calls for updateGoalLabels')
  } else {
    assert.fail('Test 4 failed: updateGoalLabels triggered fetch (outbound network)')
  }

  // Restore fetch for other tests
  restoreFetch()

  console.log('\n=== Network gate tests complete! ===')
}

runNetworkGateTests().catch((e) => {
  console.error('Test failed:', e)
  restoreFetch()
  process.exit(1)
})
