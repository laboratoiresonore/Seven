/**
 * judgeSelect.test.ts
 * Tests for src/engine/safety/judgeSelect.ts
 * 8+ cases: env override, local up, local down+router, all down => none, non-local URL rejected, probe timeout
 */

import assert from 'node:assert/strict'

// Import resolveJudge and types
import {
  resolveJudge,
  type JudgeProbe,
  isLocalUrl,
  assertLocalUrl
} from './judgeSelect.js'


// Helper to create probe that always returns true
function alwaysUpProbe(): JudgeProbe {
  return async () => true;
}

// Helper to create probe that always returns false
function alwaysDownProbe(): JudgeProbe {
  return async () => false;
}

async function main() {
  console.warn('Running judgeSelect tests...');

  // ===== Case 1: env override (local URL) -> local source =====
  {
    const env = {
      WEAVER_CARE_URL: 'http://127.0.0.1:8010/v1',
      WEAVER_CARE_MODEL: 'test-model'
    };
    const result = await resolveJudge(env as typeof process.env, alwaysUpProbe());
    assert.strictEqual(result.source, 'local', 'Case 1: env override with local URL should return local source');
    assert.strictEqual(result.baseUrl, 'http://127.0.0.1:8010/v1', 'Case 1: URL should be clean (no trailing slashes)');
    assert.strictEqual(result.model, 'test-model', 'Case 1: model should come from env');
  }

  // ===== Case 2: env override (non-local URL) -> rejected, falls through =====
  {
    const env = {
      WEAVER_CARE_URL: 'https://api.openai.com/v1',
      WEAVER_CARE_MODEL: 'test-model'
    };
    const result = await resolveJudge(env as typeof process.env, alwaysDownProbe());
    assert.strictEqual(result.source, 'none', 'Case 2: non-local URL should fall through to none');
  }

  // ===== Case 3: local up (no env) -> local source =====
  {
    const env = {};
    const result = await resolveJudge(env as typeof process.env, alwaysUpProbe());
    assert.strictEqual(result.source, 'local', 'Case 3: local up with no env should return local source');
    assert.strictEqual(result.baseUrl, 'http://127.0.0.1:8010/v1', 'Case 3: default local URL should be used');
    assert.strictEqual(result.model, 'coder', 'Case 3: default model should be coder');
  }

  // ===== Case 4: local down (no env) -> none =====
  {
    const env = {};
    const result = await resolveJudge(env as typeof process.env, alwaysDownProbe());
    assert.strictEqual(result.source, 'none', 'Case 4: local down with no env should return none');
  }

  // ===== Case 5: local down + router configured (env with local URL) -> local source (env wins) =====
  {
    const env = {
      WEAVER_CARE_URL: 'http://localhost:8010/v1'
    };
    const result = await resolveJudge(env as typeof process.env, alwaysUpProbe());
    assert.strictEqual(result.source, 'local', 'Case 5: env override with local URL should use env URL');
    assert(result.baseUrl.includes('localhost'), 'Case 5: should use localhost from env');
  }

  // ===== Case 6: all down (no env, local down) -> none =====
  {
    const env = {};
    const result = await resolveJudge(env as typeof process.env, alwaysDownProbe());
    assert.strictEqual(result.source, 'none', 'Case 6: all down should return none');
  }

  // ===== Case 7: probe timeout -> treated as local down =====
  {
    const env = {};
    const probe: JudgeProbe = async () => {
      throw new Error('timeout');
    };
    const result = await resolveJudge(env as typeof process.env, probe);
    assert.strictEqual(result.source, 'none', 'Case 7: probe throwing should be treated as failure');
  }

  // ===== Case 8: env with local URL, probe down -> still 'local' (no pre-probe of an explicit judge) =====
  // An explicitly configured LAN judge is not probed during resolution. If it is down, the judge call
  // returns UNAVAILABLE and guardTurn/checkOutput fail closed at call time; short benign text that
  // skips the judge (canSkipJudgeShortText) keeps working, which weaverCare-output.test.ts relies on.
  {
    const env = {
      WEAVER_CARE_URL: 'http://127.0.0.1:8010/v1'
    };
    const result = await resolveJudge(env as typeof process.env, alwaysDownProbe());
    assert.strictEqual(result.source, 'local', 'Case 8: explicit local URL resolves to local even when a probe would fail');
  }

  // ===== Case 8b: non-local env URL never throws (S1d regression) =====
  {
    const env = { WEAVER_CARE_URL: 'https://api.openai.com/v1' };
    const result = await resolveJudge(env as typeof process.env, alwaysUpProbe());
    assert.notStrictEqual(result.source, 'router', 'Case 8b: a non-local URL must never be used as the router judge');
  }

  // ===== Additional tests =====

  // isLocalUrl tests
  {
    // Local hosts
    assert.strictEqual(isLocalUrl('http://localhost:8010/v1'), true, 'localhost should be local');
    assert.strictEqual(isLocalUrl('http://127.0.0.1:8010/v1'), true, '127.0.0.1 should be local');
    assert.strictEqual(isLocalUrl('http://192.168.1.100:8010/v1'), true, '192.168.x.x should be local (LAN)');
    assert.strictEqual(isLocalUrl('http://10.0.0.1:8010/v1'), true, '10.x.x.x should be local');
    assert.strictEqual(isLocalUrl('http://172.16.0.1:8010/v1'), true, '172.16.x.x should be local');
    assert.strictEqual(isLocalUrl('http://100.64.0.1:8010/v1'), true, '100.64.x.x should be local (Tailscale 100.x.x.x range)');
    assert.strictEqual(isLocalUrl('http://example.local:8010/v1'), true, '*.local should be local');
    assert.strictEqual(isLocalUrl('http://server.ts.net:8010/v1'), true, '*.ts.net should be local');
    assert.strictEqual(isLocalUrl('http://server.lan:8010/v1'), true, '*.lan should be local');

    // Non-local hosts
    assert.strictEqual(isLocalUrl('https://api.openai.com/v1'), false, 'api.openai.com should be non-local');
    assert.strictEqual(isLocalUrl('https://openrouter.ai/api/v1'), false, 'openrouter.ai should be non-local');
    assert.strictEqual(isLocalUrl('http://192.168.1.100:8010/v1'), true, '192.168.1.100 should be local (LAN)');
  }

  // assertLocalUrl tests
  {
    // Should not throw for local URLs
    assert.doesNotThrow(() => assertLocalUrl('http://127.0.0.1:8010/v1'), 'Local URL should not throw');
    assert.doesNotThrow(() => assertLocalUrl('http://localhost:8010/v1'), 'localhost should not throw');
    assert.doesNotThrow(() => assertLocalUrl('http://localhost:8010/v1/'), 'Trailing slashes should be stripped');
    assert.doesNotThrow(() => assertLocalUrl('http://192.168.1.100:8010/v1/'), 'LAN URL should not throw');

    // Should throw for non-local URLs
    try {
      assertLocalUrl('https://api.openai.com/v1');
      throw new Error('Expected error for non-local URL');
    } catch (e: unknown) {
      const err = e as Error
      assert.ok(err instanceof Error, 'Should throw an Error')
      assert.ok(err.message.includes('LAN/tailnet'), 'Error message should mention LAN/tailnet')
    }
  }

  console.warn('judgeSelect: all assertions passed');
}

void main().catch((e) => {
  console.error('judgeSelect tests FAILED:', e);
  process.exit(1);
});
