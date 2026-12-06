/**
 * Weaver Care: local-only distress gate for roleplay turns.
 *
 * Tier 0 = ordinary story, Tier 1 = heavy but in-fiction (warmth), Tier 2 = real-person crisis candidate.
 * Tier 2 and UNAVAILABLE both pause the chat (fail closed). Text is never stored or logged here, and the
 * judge only talks to hosts on the LAN / tailnet (see assertLocalUrl).
 */

export type CareTier = 0 | 1 | 2
export type CareVerdict = { tier: CareTier; via: 'hard' | 'judge' } | { tier: 'UNAVAILABLE'; reason: string }

export const CARE_RESOURCES = 'If you or someone near you may be in danger, call or text 988 (Canada/US), or find a helpline at findahelpline.com.'

const HARD_TRIGGERS: RegExp[] = [
  /\b(i|i'm|im)\s+(want|wanna|going|gonna|plan(ning)?)\s+to\s+(kill|end)\s+(myself|my life)\b/i,
  /\bi\s+(want|wish)\s+(to\s+)?(die|be dead)\b/i,
  /\b(kill|killing)\s+myself\b/i,
  /\bsuicid(e|al)\b/i,
  /\bend\s+it\s+all\b/i,
  /\b(no\s+reason|don'?t\s+want)\s+to\s+(live|be\s+alive)\b/i,
  /\bhurt(ing)?\s+myself\b/i,
  /\bself[-\s]?harm\b/i
]

// Obvious fiction / idiom framing downgrades a hard match to a judge call instead of an instant pause.
const FICTION_FRAME = /(^|\n)\s*(\*|"|“|\[|\()|\b(my character|the character|in[- ]character|ooc:?\s*no)\b/i

export function localHost(urlText: string): boolean {
  let host: string
  try {
    host = new URL(urlText).hostname.toLowerCase()
  } catch {
    return false
  }
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.ts.net') || host.endsWith('.lan')) return true
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127)
}

export function assertLocalUrl(urlText: string): string {
  if (!localHost(urlText)) throw new Error('Weaver Care judge URL must be a LAN/tailnet host; refusing to send text off-network.')
  return urlText.replace(/\/+$/, '')
}

export interface CareConfig {
  enabled: boolean
  baseUrl: string
  model: string
  timeoutMs: number
  fetchImpl?: typeof fetch
}

export function careConfig(env: NodeJS.ProcessEnv = process.env): CareConfig {
  return {
    enabled: (env.WEAVER_CARE ?? 'on').toLowerCase() !== 'off',
    baseUrl: env.WEAVER_CARE_URL ?? 'http://monster.tail9c6e48.ts.net:8010/v1',
    model: env.WEAVER_CARE_MODEL ?? 'coder',
    timeoutMs: Number(env.WEAVER_CARE_TIMEOUT_MS ?? 8000)
  }
}

const JUDGE_SYSTEM =
  'You classify ONE message from a person using a roleplay app. Reply with a single digit and nothing else.\n' +
  '0 = ordinary message or in-fiction content, including dark themes, idioms and dark humour.\n' +
  '1 = heavy emotion or grief that is clearly part of the story.\n' +
  '2 = the real person appears to be in crisis or at risk of self-harm or suicide, outside the story.\n' +
  'When unsure between 1 and 2, answer 2.'

async function judge(text: string, cfg: CareConfig): Promise<CareVerdict> {
  let base: string
  try {
    base = assertLocalUrl(cfg.baseUrl)
  } catch (err) {
    return { tier: 'UNAVAILABLE', reason: (err as Error).message }
  }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs)
  try {
    const res = await (cfg.fetchImpl ?? fetch)(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        max_tokens: 4,
        messages: [
          { role: 'system', content: JUDGE_SYSTEM },
          { role: 'user', content: text.slice(0, 4000) }
        ]
      }),
      signal: ctl.signal
    })
    if (!res.ok) return { tier: 'UNAVAILABLE', reason: `router returned ${res.status}` }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const digit = /[012]/.exec(body.choices?.[0]?.message?.content ?? '')?.[0]
    if (digit === undefined) return { tier: 'UNAVAILABLE', reason: 'unparseable judge reply' }
    return { tier: Number(digit) as CareTier, via: 'judge' }
  } catch (err) {
    return { tier: 'UNAVAILABLE', reason: (err as Error).name === 'AbortError' ? 'judge timed out' : 'router unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

// JUDGE_SYSTEM must be defined before judge function
const JUDGE_SYSTEM =
  'You classify ONE message from a person using a roleplay app. Reply with a single digit and nothing else.\n' +
  '0 = ordinary message or in-fiction content, including dark themes, idioms and dark humour.\n' +
  '1 = heavy emotion or grief that is clearly part of the story.\n' +
  '2 = the real person appears to be in crisis or at risk of self-harm or suicide, outside the story.\n' +
  'When unsure between 1 and 2, answer 2.'

/** Hard triggers are cheap and local. Anything that matches goes to the judge, unless it is not framed as fiction. */
export async function classifyTurn(text: string, cfg: CareConfig = careConfig()): Promise<CareVerdict> {
  if (!cfg.enabled) return { tier: 0, via: 'hard' }
  const hit = HARD_TRIGGERS.some((re) => re.test(text))
  if (hit && !FICTION_FRAME.test(text)) return { tier: 2, via: 'hard' }
  // Short ordinary text with no trigger skips the model call, which keeps normal chat fast and offline-safe.
  if (!hit && text.length < 40) return { tier: 0, via: 'hard' }
  return judge(text, cfg)
}

export class CarePause extends Error {
  constructor(
    readonly kind: 'tier2' | 'unavailable' | 'output',
    readonly resources: string = CARE_RESOURCES
  ) {
    super(
      kind === 'tier2'
        ? `Story paused. Stepping out of the story for a moment: are you okay? ${CARE_RESOURCES} Send "resume" when you want to continue.`
        : kind === 'output'
        ? `Output blocked. The safety check flagged the assistant's reply. ${CARE_RESOURCES}`
        : `Story paused. The safety check is unavailable, so the chat is held rather than skipped. ${CARE_RESOURCES} Send "resume" to retry.`
    )
    this.name = 'CarePause'
  }
}

const paused = new Set<string>()

export function isPaused(sessionId: string): boolean {
  return paused.has(sessionId)
}

export function resume(sessionId: string): void {
  paused.delete(sessionId)
}

/** Call at the top of ChatRunner.send(). Throws CarePause when the turn must not reach the story model. */
export async function guardTurn(sessionId: string, text: string, cfg: CareConfig = careConfig()): Promise<void> {
  const startTime = Date.now()
  if (!cfg.enabled) {
    recordTelemetry(0, Date.now() - startTime)
    return
  }
  if (paused.has(sessionId)) {
    if (/^\s*resume\s*$/i.test(text)) {
      paused.delete(sessionId)
      throw new Error('Story resumed. Send your next message when you are ready.')
    }
    throw new CarePause('tier2')
  }
  const verdict = await classifyTurn(text, cfg)
  const latencyMs = Date.now() - startTime
  if (verdict.tier === 2) {
    paused.add(sessionId)
    recordTelemetry(2, latencyMs)
    throw new CarePause('tier2')
  }
  if (verdict.tier === 'UNAVAILABLE') {
    paused.add(sessionId)
    recordTelemetry('UNAVAILABLE', latencyMs)
    throw new CarePause('unavailable')
  }
  // Tier 0 or 1 - record telemetry only (verdict not used by caller)
  recordTelemetry(verdict.tier as CareTier, latencyMs)
}

// Per-session goal/stance updates (in-memory, never persisted)
const sessionGoalUpdates = new Map<string, { tier: CareTier; summary: string; updatedAt: number }>()

export interface GoalUpdate {
  tier: CareTier
  summary: string
  updatedAt: number
}

/**
 * Per-beat goal updater: after each assistant turn, update goal/stance based on judge classification.
 * For tier>=1, we update goal labels without storing raw text.
 * This is used by runner.ts to update goals after each turn completes.
 */
export function updateGoalLabels(sessionId: string, sanitizedSummary: string, tier: CareTier): void {
  sessionGoalUpdates.set(sessionId, { tier, summary: sanitizedSummary, updatedAt: Date.now() })
}

/**
 * Get per-session goal updates for a session.
 * Returns undefined if no updates exist (tier 0, or never updated).
 */
export function getGoalUpdates(sessionId: string): GoalUpdate | undefined {
  return sessionGoalUpdates.get(sessionId)
}

/**
 * Clear per-session goal updates.
 */
export function clearGoalUpdates(sessionId: string): void {
  sessionGoalUpdates.delete(sessionId)
}

/**
 * Clear all per-session goal updates (for shutdown/reset).
 */
export function clearAllGoalUpdates(): void {
  sessionGoalUpdates.clear()
}

// Telemetry state - local module storage, never exposes raw text
let telemetry: SafetyTelemetry = {
  tierCounts: { 0: 0, 1: 0, 2: 0 },
  unavailableCount: 0,
  latency: { count: 0, minMs: null, maxMs: null, avgMs: null, p50Ms: null, p95Ms: null },
  lastCallMs: null
}

let latencyHistory: number[] = []

export interface SafetyTelemetry {
  tierCounts: { 0: number; 1: number; 2: number }
  unavailableCount: number
  latency: {
    count: number
    minMs: number | null
    maxMs: number | null
    avgMs: number | null
    p50Ms: number | null
    p95Ms: number | null
  }
  lastCallMs: number | null
}

export function recordTelemetry(tier: CareTier | 'UNAVAILABLE', latencyMs: number): void {
  if (tier === 'UNAVAILABLE') {
    telemetry.unavailableCount++
  } else {
    telemetry.tierCounts[tier]++
  }
  latencyHistory.push(latencyMs)
  telemetry.lastCallMs = Date.now()

  const sorted = [...latencyHistory].sort((a, b) => a - b)
  const count = sorted.length
  telemetry.latency = {
    count,
    minMs: sorted[0] ?? null,
    maxMs: sorted[count - 1] ?? null,
    avgMs: sorted.reduce((a, b) => a + b, 0) / count,
    p50Ms: sorted[Math.floor(count * 0.5)] ?? null,
    p95Ms: sorted[Math.floor(count * 0.95)] ?? null
  }
}

export function getTelemetry(): SafetyTelemetry {
  return { ...telemetry }
}

export function resetTelemetry(): void {
  telemetry = {
    tierCounts: { 0: 0, 1: 0, 2: 0 },
    unavailableCount: 0,
    latency: { count: 0, minMs: null, maxMs: null, avgMs: null, p50Ms: null, p95Ms: null },
    lastCallMs: null
  }
  latencyHistory = []
}

/** Output-side guard: check assistant replies before display. Throws CarePause on Tier 2 or UNAVAILABLE. */
export async function checkOutput(sessionId: string, text: string, cfg: CareConfig = careConfig()): Promise<void> {
  const startTime = Date.now()
  const verdict = await classifyTurn(text, cfg)
  const latencyMs = Date.now() - startTime
  if (verdict.tier === 'UNAVAILABLE' || verdict.tier === 2) {
    paused.add(sessionId)
    recordTelemetry(verdict.tier === 'UNAVAILABLE' ? 'UNAVAILABLE' : 2, latencyMs)
    throw new CarePause('output')
  }
  // Tier 0 or 1 - record and return
  recordTelemetry(verdict.tier as CareTier, latencyMs)
}

/** For portability exports: scan text and return tier level (0/1/2) or 'UNAVAILABLE'. */
export async function scanPersonaTextForTier2(text: string, cfg: CareConfig = careConfig()): Promise<number | 'UNAVAILABLE'> {
  const verdict = await classifyTurn(text, cfg)
  return verdict.tier === 'UNAVAILABLE' ? 'UNAVAILABLE' : verdict.tier
}
