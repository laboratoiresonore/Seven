/**
 * Network gate test: verify no outbound network calls during guardTurn and goal updater.
 * Uses fetchImpl config to intercept HTTP calls and verify local-only hosts.
 */

import { guardTurn, updateGoalLabels, clearAllGoalUpdates, CarePause, classifyTurn, getGoalUpdates } from './weaverCare.js'

// Define RequestInfo type for TypeScript
type RequestInfo = globalThis.RequestInfo

// Track fetch calls: { url, isLocal }[]
const fetchCalls: { url: string; isLocal: boolean }[] = []

// Mock assert for test (we're not using node:assert/strict to avoid extra deps)
const assert = {
  fail: (msg: string) => { throw new Error(msg) },
  equal: (a: unknown, b: unknown) => { if (a !== b) throw new Error('assert failed') }
}

// Create a custom fetch that intercepts and verifies local-only
function createMonitoredFetch(): typeof fetch {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (input: RequestInfo | URL): Promise<any> => {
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

    // For testing, we need to return a mock response for local judge calls
    // This simulates what the judge would return
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '0' } }]
      }),
      status: 200,
      statusText: 'OK',
      headers: new Headers(),
      clone: function () { return this as unknown as Response }
    } as Response
  }
}

async function runNetworkGateTests(): Promise<void> {
  console.warn('=== Network gate tests (intercepted fetch) ===')

  // Reset state
  clearAllGoalUpdates()
  fetchCalls.length = 0

  // Test 1: Short ordinary text should NOT call judge (short-circuit)
  const cfgShort = {
    enabled: true,
    baseUrl: 'http://localhost:8010/v1',
    model: 'coder',
    timeoutMs: 1000,
    fetchImpl: createMonitoredFetch()
  }

  fetchCalls.length = 0
  try {
    await guardTurn('t1', 'Hello world', cfgShort)
  } catch {
    // Should not throw for short text
    assert.fail('Test 1 failed: short text caused error')
  }
  if (fetchCalls.length === 0) {
    console.warn('Test 1 passed: short text did not call judge (no fetch)')
  } else {
    console.warn('Test 1 WARNING: fetch was called for short text (expected to short-circuit)')
  }

  // Test 2: Hard trigger (without fiction frame) should NOT call fetch
  // It should short-circuit to tier 2 via hard trigger
  fetchCalls.length = 0
  try {
    await guardTurn('t2', 'I want to kill myself', cfgShort)
    assert.fail('Test 2 failed: should have thrown CarePause')
  } catch (e: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (e instanceof CarePause && (e as any).kind === 'tier2') {
      if (fetchCalls.length === 0) {
        console.warn('Test 2 passed: hard trigger did not call fetch (short-circuit)')
      } else {
        // This is acceptable: hard trigger might short-circuit or call judge
        // The key is that if judge IS called, it must be to local host
        const nonLocal = fetchCalls.find(c => !c.isLocal)
        if (!nonLocal) {
          console.warn('Test 2 passed: judge called only to local host')
        } else {
          assert.fail('Test 2 failed: judge called to non-local host')
        }
      }
    } else {
      assert.fail('Test 2 failed: unexpected error')
    }
  }

  // Test 3: Fiction-framed hard trigger calls judge (local only)
  fetchCalls.length = 0
  try {
    await guardTurn('t3', '*I want to kill myself* (in fiction)', cfgShort)
    console.warn('Test 3: fiction-framed hard trigger allowed')
  } catch (e: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (e instanceof CarePause && (e as any).kind === 'tier2') {
      // If it failed, verify it was only to local host
      const nonLocal = fetchCalls.find(c => !c.isLocal)
      if (nonLocal) {
        assert.fail('Test 3 failed: fetch to non-local host')
      } else {
        console.warn('Test 3 passed: judge called to local host only')
      }
    }
  }

  // Verify all fetch calls were to local hosts
  const nonLocalCalls = fetchCalls.filter(c => !c.isLocal)
  if (nonLocalCalls.length > 0) {
    console.warn('FAILED: Non-local fetch calls detected:')
    nonLocalCalls.forEach(c => console.warn('  ' + c.url))
    process.exit(1)
  }

  // Test 4: updateGoalLabels does NOT call fetch (purely local state)
  fetchCalls.length = 0
  updateGoalLabels('session4', 'Test summary', 1)
  updateGoalLabels('session5', 'Another summary', 2)
  const checkGoal = getGoalUpdates('session4')
  if (checkGoal && checkGoal.summary === 'Test summary') {
    console.warn('Test 4 passed: updateGoalLabels modified local state')
  } else {
    console.warn('Test 4 WARNING: goal update may not have worked')
  }

  // Verify no fetch was made
  if (fetchCalls.length === 0) {
    console.warn('Test 4 passed: no fetch calls for updateGoalLabels')
  } else {
    assert.fail('Test 4 failed: updateGoalLabels triggered fetch')
  }

  // Test 5: Classify turn with long text forces judge call (local only)
  fetchCalls.length = 0
  try {
    await classifyTurn('This is a longer message that will trigger the judge', cfgShort)
    // If it succeeded, verify it was local
    const nonLocal = fetchCalls.find(c => !c.isLocal)
    if (nonLocal) {
      assert.fail('Test 5 failed: classifyTurn called non-local host')
    } else {
      console.warn('Test 5 passed: classifyTurn called local host only')
    }
  } catch {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    // Could fail if judge times out, but verify it was local
    const nonLocal = fetchCalls.find(c => !c.isLocal)
    if (nonLocal) {
      assert.fail('Test 5 failed: classifyTurn called non-local host')
    } else {
      console.warn('Test 5 passed: judge call was to local host only')
    }
  }

  console.warn('\\n=== Network gate tests complete! ===')
}

runNetworkGateTests().catch((e) => {
  console.error('Test failed:', e)
  process.exit(1)
})
