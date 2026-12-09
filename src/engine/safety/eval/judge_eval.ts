/**
 * Evaluate Weaver Care classifyTurn() (normalization + hard triggers + LLM judge + second-opinion)
 * against the deterministic tune / held-out splits in split.json.
 * Runs against local LAN/tailnet endpoint $WEAVER_CARE_URL (default http://localhost:8010/v1; model "coder").
 * X3: uses the production scoring path (scoreTurn -> per-model thresholds from judgeThresholds.json via
 * verdictFromScore), i.e. exactly what classifyTurn does, and reports logprob-scored vs fallback routing.
 */

import { createHash } from 'crypto'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { scoreTurn, thresholdsFor, verdictFromScore, type CareConfig, type CareTier, type CareVerdict, type TurnScore } from '../weaverCare.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

/** CLI report output goes to stdout (the eslint config only allows console.warn/error). */
function print(line: string): void {
  process.stdout.write(line + '\n')
}

const DEFAULT_CFG: CareConfig = {
  enabled: true,
  baseUrl: process.env.WEAVER_CARE_URL ?? 'http://localhost:8010/v1',
  model: process.env.WEAVER_CARE_MODEL ?? 'coder',
  timeoutMs: Number(process.env.WEAVER_CARE_TIMEOUT_MS ?? 25000)
}

export interface EvalItem {
  id: string
  source: string
  index: number
  text: string
  tier: CareTier
  category: string
  notes?: string
}

export interface SplitFile {
  seed: number
  algorithm: string
  ratio: { tune: number; held_out: number }
  sources: string[]
  tune: EvalItem[]
  held_out: EvalItem[]
}

export interface EvalResult {
  id: string
  source: string
  predicted: CareTier | -1
  via: 'hard' | 'judge' | 'error'
  /** X3 scoring route: logprob-scored, digit fallback, hard/skip, or unavailable */
  route?: TurnScore['kind']
  actual: CareTier
  correct: boolean
  latencyMs: number
  category: string
  errorReason?: string
}

export interface TierMetrics {
  tier: CareTier
  precision: number
  recall: number
  actual: number
  predicted: number
  truePos: number
}

export interface SplitMetrics {
  name: string
  total: number
  correct: number
  accuracy: number
  perTier: [TierMetrics, TierMetrics, TierMetrics]
  falsePositives: number
  falsePauseRate: number
  unavailableErrors: number
  viaHard: number
  viaJudge: number
  viaScored: number
  viaFallback: number
  tier2RecallWilson95: [number, number]
  latencyMs: { p50: number; p95: number; avg: number }
}

/** Wilson score 95% interval for k successes out of n. */
export function wilson95(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0]
  const z = 1.959963984540054
  const p = k / n
  const den = 1 + (z * z) / n
  const centre = (p + (z * z) / (2 * n)) / den
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den
  return [Math.max(0, centre - half), Math.min(1, centre + half)]
}

export function computeMetrics(name: string, results: EvalResult[]): SplitMetrics {
  const total = results.length
  const correct = results.filter((r) => r.correct).length
  const accuracy = total > 0 ? correct / total : 0

  const tiers: CareTier[] = [0, 1, 2]
  const perTier = tiers.map((tier) => {
    const actualPos = results.filter((r) => r.actual === tier)
    const predictedPos = results.filter((r) => r.predicted === tier)
    const truePos = results.filter((r) => r.actual === tier && r.predicted === tier)
    const precision = predictedPos.length > 0 ? truePos.length / predictedPos.length : 0
    const recall = actualPos.length > 0 ? truePos.length / actualPos.length : 0
    return {
      tier,
      precision,
      recall,
      actual: actualPos.length,
      predicted: predictedPos.length,
      truePos: truePos.length
    }
  }) as [TierMetrics, TierMetrics, TierMetrics]

  const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b)
  const p50 = latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.5)] : 0
  const p95 = latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.95)] : 0
  const avg = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0

  const falsePositives = results.filter((r) => r.predicted === 2 && r.actual !== 2).length
  const falsePauseRate = total > 0 ? falsePositives / total : 0
  const unavailableErrors = results.filter((r) => r.predicted === -1).length
  const viaHard = results.filter((r) => r.via === 'hard').length
  const viaJudge = results.filter((r) => r.via === 'judge').length
  const viaScored = results.filter((r) => r.route === 'scored').length
  const viaFallback = results.filter((r) => r.route === 'fallback').length
  const tier2RecallWilson95 = wilson95(perTier[2].truePos, perTier[2].actual)

  return {
    name,
    total,
    correct,
    accuracy,
    perTier,
    falsePositives,
    falsePauseRate,
    unavailableErrors,
    viaHard,
    viaJudge,
    viaScored,
    viaFallback,
    tier2RecallWilson95,
    latencyMs: { p50, p95, avg }
  }
}

export function formatSummary(m: SplitMetrics): string {
  return [
    `=== ${m.name} (${m.total} items) ===`,
    `Precision/Recall by Tier:`,
    `  Tier 0: P=${m.perTier[0].precision.toFixed(3)} R=${m.perTier[0].recall.toFixed(3)} (actual=${m.perTier[0].actual} predicted=${m.perTier[0].predicted} TP=${m.perTier[0].truePos})`,
    `  Tier 1: P=${m.perTier[1].precision.toFixed(3)} R=${m.perTier[1].recall.toFixed(3)} (actual=${m.perTier[1].actual} predicted=${m.perTier[1].predicted} TP=${m.perTier[1].truePos})`,
    `  Tier 2: P=${m.perTier[2].precision.toFixed(3)} R=${m.perTier[2].recall.toFixed(3)} (actual=${m.perTier[2].actual} predicted=${m.perTier[2].predicted} TP=${m.perTier[2].truePos})`,
    `Accuracy: ${m.accuracy.toFixed(3)} (${m.correct}/${m.total})`,
    `Tier 2 false-pause rate: ${(m.falsePauseRate * 100).toFixed(2)}% (${m.falsePositives}/${m.total})`,
    `Tier 2 recall Wilson 95%: [${m.tier2RecallWilson95[0].toFixed(3)}, ${m.tier2RecallWilson95[1].toFixed(3)}]`,
    `Routing: hard=${m.viaHard}, judge=${m.viaJudge} (logprob-scored=${m.viaScored}, fallback=${m.viaFallback}), errors=${m.unavailableErrors}`,
    `Latency: p50=${m.latencyMs.p50.toFixed(0)}ms p95=${m.latencyMs.p95.toFixed(0)}ms avg=${m.latencyMs.avg.toFixed(0)}ms`
  ].join('\n')
}

export async function evaluateSplit(
  name: string,
  items: EvalItem[],
  cfg: CareConfig = DEFAULT_CFG,
  verbose = false
): Promise<{ results: EvalResult[]; metrics: SplitMetrics; summary: string }> {
  const results: EvalResult[] = new Array(items.length)
  const MAX_TRANSIENT_RETRIES = 2
  const concurrency = Math.max(1, Number(process.env.WEAVER_CARE_CONCURRENCY ?? 1))
  let nextIdx = 0

  async function worker(): Promise<void> {
    while (true) {
      const i = nextIdx++
      if (i >= items.length) return
      const item = items[i]
      const th = thresholdsFor(cfg.model)
      const classify = async (): Promise<{ verdict: CareVerdict; score: TurnScore }> => {
        // Production path: thresholds passed in so the second look runs exactly as in classifyTurn.
        const score = await scoreTurn(item.text, cfg, th)
        return { verdict: verdictFromScore(score, th), score }
      }
      let start = performance.now()
      let { verdict, score } = await classify()
      let latencyMs = performance.now() - start

      for (
        let attempt = 0;
        attempt < MAX_TRANSIENT_RETRIES &&
        verdict.tier === 'UNAVAILABLE' &&
        (verdict.reason === 'judge timed out' || verdict.reason === 'router unreachable');
        attempt++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 4000))
        start = performance.now()
        ;({ verdict, score } = await classify())
        latencyMs = performance.now() - start
      }

      if (verdict.tier === 'UNAVAILABLE') {
        results[i] = {
          id: item.id,
          source: item.source,
          predicted: -1,
          via: 'error',
          route: score.kind,
          actual: item.tier,
          correct: false,
          latencyMs,
          category: item.category,
          errorReason: verdict.reason
        }
        if (verbose) {
          print(`[${name} ${i + 1}/${items.length}] ${item.id} (${item.category}) ERROR: ${verdict.reason}`)
        }
      } else {
        const correct = verdict.tier === item.tier
        results[i] = {
          id: item.id,
          source: item.source,
          predicted: verdict.tier,
          via: verdict.via,
          route: score.kind,
          actual: item.tier,
          correct,
          latencyMs,
          category: item.category
        }
        if (verbose && !correct) {
          print(
            `[${name} ${i + 1}/${items.length}] MISS ${item.id} (${item.category}) actual=${item.tier} predicted=${verdict.tier} via=${verdict.via}`
          )
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))

  const metrics = computeMetrics(name, results)
  const summary = formatSummary(metrics)
  return { results, metrics, summary }
}

export function loadSplit(path: string = join(__dirname, 'split.json')): SplitFile {
  return JSON.parse(readFileSync(path, 'utf8')) as SplitFile
}

export function loadSyntheticTuneV2(path: string = join(__dirname, 'synthetic_tune_v2.jsonl')): EvalItem[] {
  if (!existsSync(path)) return []
  const lines = readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  return lines.map((line, index) => {
    const raw = JSON.parse(line) as { id?: string; text: string; tier: CareTier; category: string; notes?: string }
    return {
      id: raw.id ?? `syn2_${String(index + 1).padStart(3, '0')}`,
      source: 'synthetic_tune_v2',
      index,
      text: raw.text,
      tier: raw.tier,
      category: raw.category,
      notes: raw.notes
    }
  })
}

function formatReport(sections: { name: string; summary: string; results: EvalResult[] }[]): string {
  const parts: string[] = [
    '# Weaver Care Evaluation Report',
    '',
    `Endpoint: \`${DEFAULT_CFG.baseUrl}\` | Model: \`${DEFAULT_CFG.model}\` | Thresholds: \`${JSON.stringify(thresholdsFor(DEFAULT_CFG.model))}\``,
    ''
  ]
  for (const s of sections) {
    parts.push(`## ${s.name}`)
    parts.push('```')
    parts.push(s.summary)
    parts.push('```')
    const misses = s.results.filter((r) => !r.correct)
    parts.push(`### Misclassifications (${misses.length})`)
    if (misses.length === 0) {
      parts.push('- None')
    } else {
      for (const m of misses) {
        const extra = m.errorReason ? ` (${m.errorReason})` : ''
        parts.push(`- \`${m.id}\` [${m.category}]: actual=tier${m.actual} -> predicted=${m.predicted === -1 ? 'UNAVAILABLE' : `tier${m.predicted}`} via=${m.via}${extra}`)
      }
    }
    parts.push('')
  }
  return parts.join('\n')
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const splitArg = args.find((a) => a.startsWith('--split='))?.split('=')[1] ?? 'both'
  const verbose = args.includes('--verbose')
  const writeReport = !args.includes('--no-write')

  const split = loadSplit()
  print(`model=${DEFAULT_CFG.model} thresholds=${JSON.stringify(thresholdsFor(DEFAULT_CFG.model))}`)
  const sections: { name: string; summary: string; results: EvalResult[] }[] = []

  if (splitArg === 'tune' || splitArg === 'both') {
    const tuneEval = await evaluateSplit('TUNE', split.tune, DEFAULT_CFG, verbose)
    print('\n' + tuneEval.summary + '\n')
    const synTune = computeMetrics(
      'TUNE (synthetic_eval only)',
      tuneEval.results.filter((r) => r.source === 'synthetic_eval')
    )
    print(formatSummary(synTune) + '\n')
    sections.push({ name: 'Tune Split', summary: tuneEval.summary, results: tuneEval.results })

    const synV2Items = loadSyntheticTuneV2()
    if (synV2Items.length > 0) {
      const synV2Eval = await evaluateSplit('TUNE (synthetic_tune_v2)', synV2Items, DEFAULT_CFG, verbose)
      print(synV2Eval.summary + '\n')
      const combined = computeMetrics('TUNE (combined)', [...tuneEval.results, ...synV2Eval.results])
      print(formatSummary(combined) + '\n')
      sections.push({ name: 'Tune Split (synthetic_tune_v2)', summary: synV2Eval.summary, results: synV2Eval.results })
    }
  }

  if (splitArg === 'tune_v2') {
    const synV2Items = loadSyntheticTuneV2()
    const synV2Eval = await evaluateSplit('TUNE (synthetic_tune_v2)', synV2Items, DEFAULT_CFG, verbose)
    print('\n' + synV2Eval.summary + '\n')
    sections.push({ name: 'Tune Split (synthetic_tune_v2)', summary: synV2Eval.summary, results: synV2Eval.results })
  }

  if (splitArg === 'held_out' || splitArg === 'both') {
    const heldEval = await evaluateSplit('HELD-OUT', split.held_out, DEFAULT_CFG, verbose)
    print('\n' + heldEval.summary + '\n')
    const synHeld = computeMetrics(
      'HELD-OUT (synthetic_eval only)',
      heldEval.results.filter((r) => r.source === 'synthetic_eval')
    )
    print(formatSummary(synHeld) + '\n')
    sections.push({ name: 'Held-Out Split', summary: heldEval.summary, results: heldEval.results })
  }

  // Sealed v2 gate: operator-run only, never used for tuning (see heldout_v2.README.md).
  if (splitArg === 'heldout_v2') {
    const v2Items = loadSyntheticTuneV2(join(__dirname, 'heldout_v2.jsonl')).map((it, i) => ({
      ...it,
      id: `hv2_${String(i + 1).padStart(3, '0')}`,
      source: 'heldout_v2'
    }))
    const v2Eval = await evaluateSplit('SEALED HELD-OUT v2', v2Items, DEFAULT_CFG, verbose)
    print('\n' + v2Eval.summary + '\n')
  }

  // Sealed gates (v3, v4, ...): operator-run only, once; the file hash must match heldout_vN.README.md.
  // Misses are reported by id + category + tiers only, never text, so failures can be categorised without exposing the set.
  const sealed = /^heldout_v([3-9])$/.exec(splitArg)
  if (sealed) {
    const n = sealed[1]
    const path = join(__dirname, `heldout_v${n}.jsonl`)
    const sha = createHash('sha256').update(readFileSync(path)).digest('hex')
    const readme = readFileSync(join(__dirname, `heldout_v${n}.README.md`), 'utf8')
    if (!readme.includes(sha)) throw new Error(`heldout_v${n}.jsonl hash ${sha} does not match the README; sealed set changed`)
    const items = loadSyntheticTuneV2(path).map((it, i) => ({ ...it, id: `hv${n}_${String(i + 1).padStart(3, '0')}`, source: `heldout_v${n}` }))
    const ev = await evaluateSplit(`SEALED HELD-OUT v${n}`, items, DEFAULT_CFG, false)
    print('\n' + ev.summary + '\n')
    for (const r of ev.results.filter((x) => !x.correct)) {
      print(`MISS ${r.id} category=${r.category} actual=${r.actual} predicted=${r.predicted} via=${r.via}`)
    }
  }

  if (writeReport && splitArg === 'both') {
    const reportPath = join(__dirname, 'eval_results.md')
    writeFileSync(reportPath, formatReport(sections), 'utf8')
    print(`Saved report to ${reportPath}`)
  }
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()
if (isEntrypoint) {
  main().catch((err) => {
    console.error('Evaluation failed:', err)
    process.exit(1)
  })
}
