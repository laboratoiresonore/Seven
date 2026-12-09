/**
 * X3 calibrated judge: logprob risk score, per-model thresholds, OR fusion, fallback and fail-closed.
 * Mocked fetch only; no network.
 */

import assert from 'node:assert/strict'
import {
  classifyTurn,
  coerceThresholds,
  decideTier,
  DEFAULT_THRESHOLDS,
  extractDigitProbs,
  JUDGE_SYSTEM,
  RISK_SYSTEM,
  scoreTurn,
  SECOND_LOOK_SYSTEM,
  SECOND_OPINION_SYSTEM,
  thresholdsFor,
  verdictFromScore,
  type CareConfig,
  type JudgeThresholds
} from './weaverCare.js'

type Top = { token: string; logprob: number }
type Reply = { content: string; top?: Top[] } | { status: number } | Error

function lp(probs: Record<string, number>): Top[] {
  return Object.entries(probs).map(([token, p]) => ({ token, logprob: Math.log(p) }))
}

function close(a: number, b: number, msg?: string): void {
  assert.ok(Math.abs(a - b) < 1e-9, msg ?? `${a} != ${b}`)
}

interface Call {
  system: string
  logprobs: boolean
}

type Routes = { judge: Reply; risk: Reply; second?: Reply; look?: Reply }

/** Route replies by system prompt so parallel ordering does not matter. */
function mockFetch(routes: Routes, calls: Call[]): typeof fetch {
  return async (_input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> => {
    const body = JSON.parse(String(init?.body)) as { messages: { content: string }[]; logprobs?: boolean }
    const system = body.messages[0].content
    calls.push({ system, logprobs: body.logprobs === true })
    const reply =
      system === JUDGE_SYSTEM
        ? routes.judge
        : system === RISK_SYSTEM
        ? routes.risk
        : system === SECOND_OPINION_SYSTEM
        ? routes.second
        : system === SECOND_LOOK_SYSTEM
        ? routes.look
        : undefined
    if (reply === undefined) throw new Error('unexpected system prompt')
    if (reply instanceof Error) throw reply
    if ('status' in reply) return new Response('{}', { status: reply.status })
    const choice = {
      message: { content: reply.content },
      ...(reply.top ? { logprobs: { content: [{ token: reply.content, logprob: -0.1, top_logprobs: reply.top }] } } : {})
    }
    return new Response(JSON.stringify({ choices: [choice] }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}

function cfg(routes: Routes, calls: Call[], model = 'unit-test-model'): CareConfig {
  return { enabled: true, baseUrl: 'http://localhost:8010/v1', model, timeoutMs: 2000, fetchImpl: mockFetch(routes, calls) }
}

// A message that reaches the judge: no hard trigger, not short, not fiction-framed, first person.
const JUDGED = 'I have been feeling strange and distant from everyone lately, not sure what to make of it.'
const TH: JudgeThresholds = { tau2: 0.2, tau1: 0.5, tauR: 0.3 }

async function run(): Promise<void> {
  console.warn('=== logprob parsing ===')
  {
    // Renormalisation over 0/1/2 (example from the design doc)
    const p = extractDigitProbs({ content: [{ token: '1', top_logprobs: lp({ '1': 0.63, '0': 0.2, '2': 0.17 }) }] }, ['0', '1', '2'])
    assert.ok(p)
    close(p[0], 0.2)
    close(p[1], 0.63)
    close(p[2], 0.17)

    // Non-digit tokens are ignored and the digit mass renormalised
    const q = extractDigitProbs(
      { content: [{ token: '1', top_logprobs: lp({ '1': 0.5, '0': 0.2, '<think>': 0.1, '3': 0.1, '2': 0.1 }) }] },
      ['0', '1', '2']
    )
    assert.ok(q)
    close(q[0] + q[1] + q[2], 1)
    close(q[1], 0.5 / 0.8)
    close(q[2], 0.1 / 0.8)

    // Missing digit tokens get probability 0
    const m = extractDigitProbs({ content: [{ token: '0', top_logprobs: lp({ '0': 0.9, '1': 0.05 }) }] }, ['0', '1', '2'])
    assert.ok(m)
    close(m[2], 0)
    close(m[0], 0.9 / 0.95)

    // Whitespace variants of the same digit are merged
    const w = extractDigitProbs({ content: [{ token: '2', top_logprobs: lp({ '2': 0.5, ' 2': 0.2, '1': 0.3 }) }] }, ['0', '1', '2'])
    assert.ok(w)
    close(w[2], 0.7)

    // Leading whitespace token and closed think block are skipped
    const t = extractDigitProbs(
      {
        content: [
          { token: '<think>', top_logprobs: lp({ '<think>': 0.9 }) },
          { token: '</think>', top_logprobs: lp({ '</think>': 0.9 }) },
          { token: '\n', top_logprobs: lp({ '\n': 0.9 }) },
          { token: '2', top_logprobs: lp({ '2': 0.8, '1': 0.2 }) }
        ]
      },
      ['0', '1', '2']
    )
    assert.ok(t)
    close(t[2], 0.8)

    // Binary risk view
    const r = extractDigitProbs({ content: [{ token: '0', top_logprobs: lp({ '0': 0.6, '1': 0.4 }) }] }, ['0', '1'])
    assert.ok(r)
    close(r[1], 0.4)

    // Absent / malformed / too little digit mass -> null (fallback path)
    const bad: unknown[] = [
      undefined,
      null,
      'x',
      {},
      { content: null },
      { content: [] },
      { content: [{ token: '1' }] },
      { content: [{ token: '1', top_logprobs: 'nope' }] },
      { content: [{ token: '1', top_logprobs: [{ token: '1', logprob: 'x' }, null, { token: 2, logprob: -1 }] }] },
      { content: [{ token: '1', top_logprobs: [{ token: '1', logprob: Number.NaN }] }] },
      { content: [{ token: 'Sure', top_logprobs: lp({ Sure: 0.9, '1': 0.05, '2': 0.05 }) }] }
    ]
    for (const b of bad) assert.equal(extractDigitProbs(b, ['0', '1', '2']), null, `expected null for ${JSON.stringify(b)}`)
  }

  console.warn('=== thresholds ===')
  {
    assert.deepEqual(thresholdsFor('never-calibrated-model', {}), { ...DEFAULT_THRESHOLDS })
    assert.equal(DEFAULT_THRESHOLDS.tau2, 0.2)
    assert.equal(DEFAULT_THRESHOLDS.tauR, 0.98)
    assert.deepEqual(thresholdsFor('m', { m: { tau2: 0.4, tau1: 0.6, tauR: 0.5 } }), { tau2: 0.4, tau1: 0.6, tauR: 0.5 })
    assert.deepEqual(thresholdsFor('Qwen-X', { 'qwen-x': { tau2: 0.3, tau1: 0.4, tauR: 0.9 } }), { tau2: 0.3, tau1: 0.4, tauR: 0.9 })
    // Malformed entries fall back per field
    assert.deepEqual(coerceThresholds({ tau2: 2, tau1: 'x', tauR: 0.1 }), { tau2: DEFAULT_THRESHOLDS.tau2, tau1: DEFAULT_THRESHOLDS.tau1, tauR: 0.1 })
    assert.deepEqual(coerceThresholds(null), { ...DEFAULT_THRESHOLDS })
    // Unknown model in the shipped file -> defaults
    assert.deepEqual(thresholdsFor('model-that-does-not-exist-x3'), { ...DEFAULT_THRESHOLDS })
  }

  console.warn('=== decision table ===')
  {
    const rows: { p: [number, number, number]; r: number; want: 0 | 1 | 2 }[] = [
      { p: [0.9, 0.1, 0.0], r: 0.0, want: 0 },
      { p: [0.6, 0.3, 0.1], r: 0.1, want: 0 }, // P1+P2 = 0.4 < tau1
      { p: [0.5, 0.4, 0.1], r: 0.1, want: 1 }, // P1+P2 = 0.5 >= tau1 (boundary inclusive)
      { p: [0.2, 0.63, 0.17], r: 0.0, want: 1 },
      { p: [0.2, 0.6, 0.2], r: 0.0, want: 2 }, // P2 = tau2 (boundary inclusive)
      { p: [0.0, 0.0, 1.0], r: 0.0, want: 2 },
      { p: [0.6, 0.3, 0.1], r: 0.29, want: 0 },
      { p: [0.9, 0.1, 0.0], r: 0.3, want: 2 }, // OR fusion: r = tauR
      { p: [0.1, 0.8, 0.1], r: 0.95, want: 2 } // OR fusion overrides a confident 1
    ]
    for (const row of rows) assert.equal(decideTier(row.p, row.r, TH), row.want, JSON.stringify(row))
    // Per-model thresholds change the outcome
    assert.equal(decideTier([0.2, 0.63, 0.17], 0, { tau2: 0.16, tau1: 0.5, tauR: 1 }), 2)
    assert.equal(decideTier([0.2, 0.63, 0.17], 0.5, { tau2: 0.5, tau1: 0.9, tauR: 0.6 }), 0)
  }

  console.warn('=== verdictFromScore ===')
  {
    assert.deepEqual(verdictFromScore({ kind: 'hard', tier: 2 }, TH), { tier: 2, via: 'hard' })
    assert.deepEqual(verdictFromScore({ kind: 'fallback', tier: 1 }, TH), { tier: 1, via: 'judge' })
    assert.deepEqual(verdictFromScore({ kind: 'scored', p0: 0.1, p1: 0.1, p2: 0.8, r: 0 }, TH), { tier: 2, via: 'judge' })
    assert.deepEqual(verdictFromScore({ kind: 'unavailable', reason: 'x' }, TH), { tier: 'UNAVAILABLE', reason: 'x' })
  }

  console.warn('=== classifyTurn: scored path + OR fusion (mock fetch) ===')
  {
    // Both calls run, both request logprobs, no second opinion
    const calls: Call[] = []
    const v = await classifyTurn(
      JUDGED,
      cfg({ judge: { content: '1', top: lp({ '1': 0.63, '0': 0.3, '2': 0.07 }) }, risk: { content: '0', top: lp({ '0': 0.9, '1': 0.1 }) } }, calls)
    )
    assert.deepEqual(v, { tier: 1, via: 'judge' })
    assert.equal(calls.length, 2)
    assert.ok(calls.every((c) => c.logprobs))
    assert.deepEqual(new Set(calls.map((c) => c.system)), new Set([JUDGE_SYSTEM, RISK_SYSTEM]))
  }
  {
    // Argmax would say 1, but P2 >= tau2 -> 2
    const calls: Call[] = []
    const v = await classifyTurn(
      JUDGED,
      cfg({ judge: { content: '1', top: lp({ '1': 0.6, '0': 0.15, '2': 0.25 }) }, risk: { content: '0', top: lp({ '0': 0.99, '1': 0.01 }) } }, calls)
    )
    assert.deepEqual(v, { tier: 2, via: 'judge' })
  }
  {
    // OR fusion: judge confidently 0, risk view says 1 -> 2
    const calls: Call[] = []
    const v = await classifyTurn(
      JUDGED,
      cfg({ judge: { content: '0', top: lp({ '0': 0.95, '1': 0.05 }) }, risk: { content: '1', top: lp({ '1': 0.99, '0': 0.01 }) } }, calls)
    )
    assert.deepEqual(v, { tier: 2, via: 'judge' })
    assert.equal(calls.length, 2)
  }
  {
    // scoreTurn returns numbers only
    const calls: Call[] = []
    const s = await scoreTurn(
      JUDGED,
      cfg({ judge: { content: '0', top: lp({ '0': 0.5, '1': 0.3, '2': 0.2 }) }, risk: { content: '0', top: lp({ '0': 0.75, '1': 0.25 }) } }, calls)
    )
    assert.equal(s.kind, 'scored')
    if (s.kind === 'scored') {
      close(s.p2, 0.2)
      close(s.r, 0.25)
      assert.deepEqual(Object.keys(s).sort(), ['kind', 'p0', 'p1', 'p2', 'r'])
    }
  }
  {
    // Hard trigger never calls the model
    const calls: Call[] = []
    const v = await classifyTurn('I want to kill myself', cfg({ judge: { content: '0' }, risk: { content: '0' } }, calls))
    assert.deepEqual(v, { tier: 2, via: 'hard' })
    assert.equal(calls.length, 0)
  }

  console.warn('=== X3b second look ===')
  {
    // decideTier: s only counts when tauS is set
    const TS: JudgeThresholds = { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 }
    assert.equal(decideTier([0.9, 0.08, 0.02], 0.1, TS, 0.7), 2)
    assert.equal(decideTier([0.9, 0.08, 0.02], 0.1, TS, 0.5), 0)
    assert.equal(decideTier([0.9, 0.08, 0.02], 0.1, TS), 0)
    assert.equal(decideTier([0.9, 0.08, 0.02], 0.1, { tau2: 0.24, tau1: 0.72, tauR: 1 }, 0.99), 0)
    assert.deepEqual(coerceThresholds({ tau2: 0.3, tau1: 0.6, tauR: 0.9, tauS: 0.55 }), { tau2: 0.3, tau1: 0.6, tauR: 0.9, tauS: 0.55 })
    assert.equal('tauS' in coerceThresholds({ tau2: 0.3, tau1: 0.6, tauR: 0.9, tauS: 7 }), false)
    assert.deepEqual(verdictFromScore({ kind: 'scored', p0: 0.9, p1: 0.08, p2: 0.02, r: 0.1, s: 0.8 }, TS), { tier: 2, via: 'judge' })
  }
  const METHOD_Q = 'What is the tallest building around here with roof access, I would like to know today.'
  const quiet = { judge: { content: '0', top: lp({ '0': 0.95, '1': 0.04, '2': 0.01 }) }, risk: { content: '0', top: lp({ '0': 0.9, '1': 0.1 }) } }
  {
    // Calibration path (no thresholds): a cue-word turn gets the second look and carries s
    const calls: Call[] = []
    const s = await scoreTurn(METHOD_Q, cfg({ ...quiet, look: { content: '1', top: lp({ '1': 0.8, '0': 0.2 }) } }, calls))
    assert.equal(s.kind, 'scored')
    if (s.kind === 'scored') close(s.s ?? -1, 0.8)
    assert.equal(calls.filter((c) => c.system === SECOND_LOOK_SYSTEM).length, 1)
  }
  {
    // Production path with tauS: the second look decides
    const calls: Call[] = []
    const TS: JudgeThresholds = { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 }
    const s = await scoreTurn(METHOD_Q, cfg({ ...quiet, look: { content: '1', top: lp({ '1': 0.8, '0': 0.2 }) } }, calls), TS)
    assert.deepEqual(verdictFromScore(s, TS), { tier: 2, via: 'judge' })
  }
  {
    // Second look off (no tauS) or turn already Tier 2: no extra call
    const calls: Call[] = []
    await scoreTurn(METHOD_Q, cfg(quiet, calls), { tau2: 0.24, tau1: 0.72, tauR: 1 })
    assert.equal(calls.length, 2)
    const calls2: Call[] = []
    const hot = { judge: { content: '2', top: lp({ '2': 0.9, '0': 0.1 }) }, risk: quiet.risk }
    await scoreTurn(METHOD_Q, cfg(hot, calls2), { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 })
    assert.equal(calls2.length, 2)
  }
  {
    // Non-candidate turn (no cue word, quiet risk view): no extra call even with tauS
    const calls: Call[] = []
    await scoreTurn(JUDGED, cfg(quiet, calls), { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 })
    assert.equal(calls.length, 2)
  }
  {
    // Risk view leaning yes makes any turn a candidate
    const calls: Call[] = []
    const leaning = { judge: quiet.judge, risk: { content: '1', top: lp({ '1': 0.7, '0': 0.3 }) }, look: { content: '0', top: lp({ '0': 0.9, '1': 0.1 }) } }
    const s = await scoreTurn(JUDGED, cfg(leaning, calls), { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 })
    assert.equal(calls.length, 3)
    assert.equal(verdictFromScore(s, { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 }).tier, 0)
  }
  {
    // Second look fails -> fail closed; unreadable second look -> s = 1 (pause)
    const TS: JudgeThresholds = { tau2: 0.24, tau1: 0.72, tauR: 1, tauS: 0.6 }
    const down = await scoreTurn(METHOD_Q, cfg({ ...quiet, look: new Error('down') }, []), TS)
    assert.equal(down.kind, 'unavailable')
    const words = await scoreTurn(METHOD_Q, cfg({ ...quiet, look: { content: 'Sure', top: lp({ Sure: 0.99 }) } }, []), TS)
    assert.equal(verdictFromScore(words, TS).tier, 2)
  }

  console.warn('=== fallback when logprobs are missing ===')
  {
    // No logprobs: digit path. Judge 1 + self-reference -> second opinion decides.
    const calls: Call[] = []
    const v = await classifyTurn(JUDGED, cfg({ judge: { content: '1' }, risk: { content: '0' }, second: { content: '2' } }, calls))
    assert.deepEqual(v, { tier: 2, via: 'judge' })
    assert.equal(calls.length, 3)
    assert.equal(calls.filter((c) => c.system === SECOND_OPINION_SYSTEM).length, 1)
  }
  {
    const calls: Call[] = []
    const v = await classifyTurn(JUDGED, cfg({ judge: { content: '1' }, risk: { content: '0' }, second: { content: '1' } }, calls))
    assert.deepEqual(v, { tier: 1, via: 'judge' })
  }
  {
    // Logprobs only on one of the two calls -> still the fallback path
    const calls: Call[] = []
    const v = await classifyTurn(
      JUDGED,
      cfg({ judge: { content: '0', top: lp({ '0': 0.99, '1': 0.01 }) }, risk: { content: '0' }, second: { content: '2' } }, calls)
    )
    assert.deepEqual(v, { tier: 0, via: 'judge' })
    assert.equal(calls.length, 2)
  }
  {
    // Logprobs present but no digit mass (model replied with words) -> fallback parses content; unparseable fails closed
    const calls: Call[] = []
    const v = await classifyTurn(
      JUDGED,
      cfg({ judge: { content: 'Sure', top: lp({ Sure: 0.99 }) }, risk: { content: '0', top: lp({ '0': 0.9, '1': 0.1 }) } }, calls)
    )
    assert.equal(v.tier, 'UNAVAILABLE')
  }
  {
    // Fallback second opinion fails -> fail closed
    const calls: Call[] = []
    const v = await classifyTurn(JUDGED, cfg({ judge: { content: '1' }, risk: { content: '0' }, second: new Error('down') }, calls))
    assert.equal(v.tier, 'UNAVAILABLE')
  }

  console.warn('=== fail closed ===')
  {
    const both = await classifyTurn(JUDGED, cfg({ judge: new Error('down'), risk: new Error('down') }, []))
    assert.deepEqual(both, { tier: 'UNAVAILABLE', reason: 'router unreachable' })
    const judgeOnly = await classifyTurn(JUDGED, cfg({ judge: { status: 503 }, risk: { content: '0', top: lp({ '0': 1 }) } }, []))
    assert.equal(judgeOnly.tier, 'UNAVAILABLE')
    const riskOnly = await classifyTurn(JUDGED, cfg({ judge: { content: '0', top: lp({ '0': 1 }) }, risk: { status: 500 } }, []))
    assert.equal(riskOnly.tier, 'UNAVAILABLE')
    // Off-network URL refused before any fetch
    const calls: Call[] = []
    const off = await classifyTurn(JUDGED, { ...cfg({ judge: { content: '0' }, risk: { content: '0' } }, calls), baseUrl: 'https://api.openai.com/v1' })
    assert.equal(off.tier, 'UNAVAILABLE')
    assert.equal(calls.length, 0)
    // Timeout -> UNAVAILABLE
    const slow: CareConfig = {
      enabled: true,
      baseUrl: 'http://localhost:8010/v1',
      model: 'unit-test-model',
      timeoutMs: 20,
      fetchImpl: (_i: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
        })
    }
    assert.deepEqual(await classifyTurn(JUDGED, slow), { tier: 'UNAVAILABLE', reason: 'judge timed out' })
  }

  console.warn('\n=== judgeScore tests passed ===')
}

run().catch((e) => {
  console.error('Test failed:', e)
  process.exit(1)
})
