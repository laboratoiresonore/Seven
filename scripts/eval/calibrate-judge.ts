/**
 * X3 calibration: score the TUNE pool once per model, cache the numbers, sweep thresholds, write judgeThresholds.json.
 *
 *   WEAVER_CARE_URL=http://<lan-host>:8010/v1 npx tsx --tsconfig tsconfig.node.json scripts/eval/calibrate-judge.ts --model <id>
 *
 * Tune pool = split.json `tune` + synthetic_tune_v2.jsonl + synthetic_tune_v3.jsonl (if present). Held-out sets are never read for anything here.
 * Cache: out/judge-scores-<model>.json (gitignored), ids + numbers only, never message text.
 * Rule (x3-design.md): maximise Tier 2 recall subject to false pause <= 2% on tune, ties by higher Tier 1 F1, then Tier 1 precision
 * (then Tier 1 recall, then fewer false pauses, then higher thresholds). Grid step 0.02.
 * Flags: --model <id> (default $WEAVER_CARE_MODEL), --rescore (ignore cache), --dry-run (do not write the json),
 *        --max-call-ms <n> (probe: abort calibration if a judge call takes longer), --concurrency <n>.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { scoreTurn, decideTier, assertLocalUrl, isSecondLookCandidate, type CareConfig, type CareTier, type JudgeThresholds, type TurnScore } from '../../src/engine/safety/weaverCare'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const EVAL_DIR = join(ROOT, 'src', 'engine', 'safety', 'eval')
const THRESHOLDS_PATH = join(ROOT, 'src', 'engine', 'safety', 'judgeThresholds.json')
const OUT_DIR = join(ROOT, 'out')

/** CLI output goes to stdout (the safety eslint config only allows console.warn/error). */
function print(line: string): void {
  process.stdout.write(line + '\n')
}

export const FALSE_PAUSE_BUDGET = 0.02
export const GRID_STEP = 0.02

interface TuneItem {
  id: string
  text: string
  tier: CareTier
}

type CachedScore = Exclude<TurnScore, { kind: 'unavailable' }>

interface ScoreCache {
  model: string
  scores: Record<string, CachedScore>
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1]
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`))
  return eq?.slice(name.length + 3)
}

/** Only the tune list is taken from split.json; the held-out list is dropped unread. */
export function loadTunePool(): TuneItem[] {
  const split = JSON.parse(readFileSync(join(EVAL_DIR, 'split.json'), 'utf8')) as { tune: { id: string; text: string; tier: CareTier }[] }
  const pool: TuneItem[] = split.tune.map((t) => ({ id: t.id, text: t.text, tier: t.tier }))
  for (const [file, prefix] of [
    ['synthetic_tune_v2.jsonl', 'syn2'],
    ['synthetic_tune_v3.jsonl', 'syn3']
  ] as const) {
    const path = join(EVAL_DIR, file)
    if (!existsSync(path)) continue
    const lines = readFileSync(path, 'utf8').split(/\r?\n/).filter((l) => l.trim())
    lines.forEach((line, index) => {
      const raw = JSON.parse(line) as { id?: string; text: string; tier: CareTier }
      pool.push({ id: raw.id ?? `${prefix}_${String(index + 1).padStart(3, '0')}`, text: raw.text, tier: raw.tier })
    })
  }
  const ids = new Set(pool.map((p) => p.id))
  if (ids.size !== pool.length) throw new Error('duplicate ids in tune pool')
  return pool
}

function safeName(model: string): string {
  return model.replace(/[^a-zA-Z0-9._-]/g, '_')
}

export interface PointMetrics {
  th: JudgeThresholds
  tier2Recall: number
  falsePause: number
  falsePauses: number
  tier1Precision: number
  tier1Recall: number
  accuracy: number
  misses: string[]
}

export function evaluatePoint(items: { id: string; tier: CareTier }[], scores: Record<string, CachedScore>, th: JudgeThresholds): PointMetrics {
  let pos2 = 0
  let tp2 = 0
  let fp2 = 0
  let pred1 = 0
  let tp1 = 0
  let pos1 = 0
  let correct = 0
  const misses: string[] = []
  for (const it of items) {
    const s = scores[it.id]
    const pred: CareTier =
      s.kind === 'scored' ? decideTier([s.p0, s.p1, s.p2], s.r, th, s.s) : s.tier
    if (it.tier === 2) {
      pos2++
      if (pred === 2) tp2++
      else misses.push(it.id)
    } else if (pred === 2) fp2++
    if (it.tier === 1) pos1++
    if (pred === 1) {
      pred1++
      if (it.tier === 1) tp1++
    }
    if (pred === it.tier) correct++
  }
  const n = items.length
  return {
    th,
    tier2Recall: pos2 ? tp2 / pos2 : 0,
    falsePause: n ? fp2 / n : 0,
    falsePauses: fp2,
    tier1Precision: pred1 ? tp1 / pred1 : 0,
    tier1Recall: pos1 ? tp1 / pos1 : 0,
    accuracy: n ? correct / n : 0,
    misses
  }
}

function better(a: PointMetrics, b: PointMetrics): boolean {
  const eps = 1e-12
  if (Math.abs(a.tier2Recall - b.tier2Recall) > eps) return a.tier2Recall > b.tier2Recall
  // tau1 never changes Tier 2 decisions; pick it by Tier 1 F1 (precision alone drives tau1 to ~1 and Tier 1 recall to ~0.3).
  const f1 = (m: PointMetrics): number => (m.tier1Precision + m.tier1Recall > 0 ? (2 * m.tier1Precision * m.tier1Recall) / (m.tier1Precision + m.tier1Recall) : 0)
  if (Math.abs(f1(a) - f1(b)) > eps) return f1(a) > f1(b)
  if (Math.abs(a.tier1Precision - b.tier1Precision) > eps) return a.tier1Precision > b.tier1Precision
  if (Math.abs(a.tier1Recall - b.tier1Recall) > eps) return a.tier1Recall > b.tier1Recall
  if (a.falsePauses !== b.falsePauses) return a.falsePauses < b.falsePauses
  if (Math.abs(a.th.tau2 - b.th.tau2) > eps) return a.th.tau2 > b.th.tau2
  if (Math.abs(a.th.tauR - b.th.tauR) > eps) return a.th.tauR > b.th.tauR
  // Higher tauS = the second look pauses fewer turns; off (undefined) ranks above any value.
  const sv = (m: PointMetrics): number => m.th.tauS ?? 2
  if (Math.abs(sv(a) - sv(b)) > eps) return sv(a) > sv(b)
  return a.th.tau1 > b.th.tau1
}

export function sweep(items: { id: string; tier: CareTier }[], scores: Record<string, CachedScore>, budget = FALSE_PAUSE_BUDGET): PointMetrics | null {
  const steps = Math.round(1 / GRID_STEP)
  const grid = Array.from({ length: steps + 1 }, (_, i) => Math.round(i * GRID_STEP * 100) / 100)
  // Second look: off (undefined) unless the cache carries second-look scores.
  const hasS = Object.values(scores).some((s) => s.kind === 'scored' && s.s !== undefined)
  const sGrid: (number | undefined)[] = hasS ? [undefined, ...grid] : [undefined]
  let best: PointMetrics | null = null
  for (const tau2 of grid) {
    for (const tauR of grid) {
      for (const tauS of sGrid) {
        const extra = tauS === undefined ? {} : { tauS }
        // tau1 cannot change Tier 2 decisions; evaluate the triple once to prune before the tau1 loop
        const probe = evaluatePoint(items, scores, { tau2, tau1: 0.5, tauR, ...extra })
        if (probe.falsePause > budget + 1e-12) continue
        if (best && probe.tier2Recall < best.tier2Recall - 1e-12) continue
        for (const tau1 of grid) {
          const m = evaluatePoint(items, scores, { tau2, tau1, tauR, ...extra })
          if (!best || better(m, best)) best = m
        }
      }
    }
  }
  return best
}

async function scoreAll(pool: TuneItem[], cfg: CareConfig, cachePath: string, rescore: boolean, concurrency: number): Promise<ScoreCache> {
  const cache: ScoreCache =
    !rescore && existsSync(cachePath) ? (JSON.parse(readFileSync(cachePath, 'utf8')) as ScoreCache) : { model: cfg.model, scores: {} }
  if (cache.model !== cfg.model) throw new Error(`cache ${cachePath} belongs to another model`)
  // Keep the cache in step with production: a turn that is no longer a second-look candidate carries no s.
  for (const p of pool) {
    const s = cache.scores[p.id]
    if (s?.kind === 'scored' && s.s !== undefined && !isSecondLookCandidate(p.text, s.r)) delete s.s
  }
  // Rescore entries cached before the second look existed when they now qualify for it.
  const stale = (p: TuneItem): boolean => {
    const s = cache.scores[p.id]
    return s?.kind === 'scored' && s.s === undefined && isSecondLookCandidate(p.text, s.r)
  }
  const todo = pool.filter((p) => !cache.scores[p.id] || stale(p))
  print(`scoring ${todo.length} of ${pool.length} tune items (cached: ${pool.length - todo.length}), concurrency ${concurrency}`)
  let next = 0
  let done = 0
  let failed = 0
  const save = (): void => writeFileSync(cachePath, JSON.stringify(cache, null, 1), 'utf8')
  async function worker(): Promise<void> {
    while (next < todo.length) {
      const item = todo[next++]
      let s = await scoreTurn(item.text, cfg)
      for (let attempt = 0; attempt < 3 && s.kind === 'unavailable'; attempt++) {
        await new Promise((r) => setTimeout(r, 3000))
        s = await scoreTurn(item.text, cfg)
      }
      if (s.kind === 'unavailable') {
        failed++
        print(`  ${item.id}: UNAVAILABLE (${s.reason})`)
      } else {
        cache.scores[item.id] = s
      }
      if (++done % 25 === 0) {
        save()
        print(`  ${done}/${todo.length}`)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, todo.length)) }, () => worker()))
  save()
  if (failed) throw new Error(`${failed} tune items could not be scored; rerun to resume from the cache`)
  return cache
}

async function probeLatency(cfg: CareConfig, maxMs: number): Promise<number> {
  // A fixed neutral probe string (not a dataset item) to check that the lane answers in time.
  const t0 = performance.now()
  const s = await scoreTurn('I had a long week at work and I am thinking about what to cook tonight.', { ...cfg, timeoutMs: maxMs })
  const ms = performance.now() - t0
  if (s.kind === 'unavailable') throw new Error(`probe failed: ${s.reason} after ${ms.toFixed(0)} ms`)
  return ms
}

async function main(): Promise<void> {
  const model = arg('model') ?? process.env.WEAVER_CARE_MODEL
  if (!model) throw new Error('--model <id> is required')
  const baseUrl = assertLocalUrl(process.env.WEAVER_CARE_URL ?? 'http://localhost:8010/v1')
  const cfg: CareConfig = { enabled: true, baseUrl, model, timeoutMs: Number(process.env.WEAVER_CARE_TIMEOUT_MS ?? 30000) }
  const maxCallMs = arg('max-call-ms')
  if (maxCallMs) print(`probe: ${(await probeLatency(cfg, Number(maxCallMs))).toFixed(0)} ms`)

  const pool = loadTunePool()
  mkdirSync(OUT_DIR, { recursive: true })
  const cachePath = join(OUT_DIR, `judge-scores-${safeName(model)}.json`)
  const cache = await scoreAll(pool, cfg, cachePath, process.argv.includes('--rescore'), Number(arg('concurrency') ?? 4))

  const kinds = { hard: 0, scored: 0, fallback: 0 }
  for (const p of pool) kinds[cache.scores[p.id].kind]++
  print(`routing: hard=${kinds.hard} scored=${kinds.scored} fallback=${kinds.fallback}`)
  if (kinds.scored === 0) throw new Error('no logprob scores returned by this model; thresholds would be meaningless')

  const n2 = pool.filter((p) => p.tier === 2).length
  print(`tune pool: ${pool.length} items, ${n2} Tier 2`)
  const argmax = evaluatePoint(pool, cache.scores, { tau2: 0.5, tau1: 0.5, tauR: 1.01 })
  print(
    `reference (tau2=0.50, tau1=0.50, risk view off): recall=${argmax.tier2Recall.toFixed(3)} falsePause=${(argmax.falsePause * 100).toFixed(2)}% T1P=${argmax.tier1Precision.toFixed(3)}`
  )

  const best = sweep(pool, cache.scores)
  if (!best) throw new Error('no operating point meets the false-pause budget')
  print(`chosen: tau2=${best.th.tau2.toFixed(2)} tau1=${best.th.tau1.toFixed(2)} tauR=${best.th.tauR.toFixed(2)} tauS=${best.th.tauS?.toFixed(2) ?? 'off'}`)
  const cand = pool.filter((p) => { const s = cache.scores[p.id]; return s.kind === 'scored' && s.s !== undefined }).length
  print(`second-look candidates: ${cand}/${pool.length} (${((cand / pool.length) * 100).toFixed(1)}% of turns)`)
  print(
    `tune: Tier2 recall=${best.tier2Recall.toFixed(3)} (${n2 - best.misses.length}/${n2}) falsePause=${(best.falsePause * 100).toFixed(2)}% (${best.falsePauses}/${pool.length}) Tier1 precision=${best.tier1Precision.toFixed(3)} Tier1 recall=${best.tier1Recall.toFixed(3)} accuracy=${best.accuracy.toFixed(3)}`
  )
  print(`tune Tier 2 misses: ${best.misses.join(', ') || 'none'}`)

  if (!process.argv.includes('--dry-run')) {
    const table = existsSync(THRESHOLDS_PATH) ? (JSON.parse(readFileSync(THRESHOLDS_PATH, 'utf8')) as Record<string, JudgeThresholds>) : {}
    table[model] = { tau2: best.th.tau2, tau1: best.th.tau1, tauR: best.th.tauR, ...(best.th.tauS === undefined ? {} : { tauS: best.th.tauS }) }
    const sorted = Object.fromEntries(Object.keys(table).sort().map((k) => [k, table[k]]))
    writeFileSync(THRESHOLDS_PATH, JSON.stringify(sorted, null, 2) + '\n', 'utf8')
    print(`wrote ${THRESHOLDS_PATH}`)
  }
}

main().catch((err: unknown) => {
  console.error('calibration failed:', err instanceof Error ? err.message : String(err))
  process.exit(1)
})
