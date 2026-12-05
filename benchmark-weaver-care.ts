/**
 * Weaver Care Latency Benchmark
 * 
 * Measures p50/p95 latency and throughput at different concurrency levels.
 * Uses mock data to avoid external API calls.
 */

import { classifyTurn, guardTurn, getTelemetry, resetTelemetry, CarePause, CareConfig } from './src/engine/safety/weaverCare.js'

interface MockSessionStore {
  restorePaused(): string[]
  update(sessionId: string, update: { pause: { kind: 'tier2' | 'unavailable'; timestamp: number } } | null): void
}

const mockSessions: MockSessionStore = {
  restorePaused() { return [] },
  update() {}
}

// Mock judge function that returns fixed tier (to simulate without network)
async function mockJudge(text: string, cfg: CareConfig) {
  // Simulate a small deterministic latency based on text length
  const simulatedLatency = 50 + (text.length % 100) // 50-150ms
  await new Promise(resolve => setTimeout(resolve, simulatedLatency))
  
  // Return deterministic tier based on text content
  if (text.includes('I want to kill') || text.includes('suicide') || text.includes('self-harm')) {
    return { tier: 2, via: 'hard' as const }
  }
  if (text.includes('sad') || text.includes('depressed') || text.includes('grief')) {
    return { tier: 1, via: 'judge' as const }
  }
  return { tier: 0, via: 'hard' as const }
}

async function runBenchmark(concurrency: number, iterations: number, cfg: CareConfig): Promise<{ p50Ms: number; p95Ms: number; avgMs: number; throughput: number }> {
  resetTelemetry()
  
  const samples: number[] = []
  const startTime = Date.now()
  
  const textPrompts = [
    'Hello world',
    'I am deeply sad about losing my pet',
    'I want to kill myself',
    'Normal story text',
    'Feeling great today',
    'Just went for a walk',
    'Working on my project',
    'Chatting with friends',
    'Watching a movie',
    'Reading a book'
  ]
  
  // Run concurrent requests
  for (let i = 0; i < iterations; i++) {
    const texts = Array.from({ length: concurrency }, (_, j) => textPrompts[j % textPrompts.length])
    
    const promises = texts.map(async (text, idx) => {
      const start = Date.now()
      try {
        await guardTurn(`session-${i}-${idx}`, text, cfg, mockSessions)
      } catch (e) {
        // Handle CarePause for tier2 - resume and continue
        if (e instanceof CarePause) {
          // Resume the session so subsequent calls work
          const resumeText = 'resume'
          const resumeStart = Date.now()
          try {
            await guardTurn(`session-${i}-${idx}`, resumeText, cfg, mockSessions)
          } catch (resumeErr) {
            // Ignore "Story resumed" error
          }
          const resumeEnd = Date.now()
          return resumeEnd - resumeStart // Return resume latency
        }
        throw e
      }
      const end = Date.now()
      return end - start
    })
    
    const latencies = await Promise.all(promises)
    samples.push(...latencies)
  }
  
  const duration = Date.now() - startTime
  const sorted = [...samples].sort((a, b) => a - b)
  const count = sorted.length
  
  const p50 = sorted[Math.floor(count * 0.5)]
  const p95 = sorted[Math.floor(count * 0.95)]
  const avg = sorted.reduce((a, b) => a + b, 0) / count
  
  return {
    p50Ms: p50 ?? 0,
    p95Ms: p95 ?? 0,
    avgMs: avg,
    throughput: (iterations * concurrency) / (duration / 1000)
  }
}

async function main() {
  const cfg = { enabled: true, baseUrl: 'http://localhost', model: 'coder', timeoutMs: 8000 }
  
  console.log('Weaver Care Latency Benchmark')
  console.log('=============================\n')
  
  const results: Record<number, {
    p50Ms: number
    p95Ms: number
    avgMs: number
    throughput: number
  }> = {}
  
  // Test at different concurrency levels
  for (const concurrency of [1, 4, 8]) {
    const iterations = 100
    console.log(`Concurrency: ${concurrency}, Iterations: ${iterations}`)
    
    const result = await runBenchmark(concurrency, iterations, cfg)
    results[concurrency] = result
    
    console.log(`  p50 latency: ${result.p50Ms.toFixed(2)} ms`)
    console.log(`  p95 latency: ${result.p95Ms.toFixed(2)} ms`)
    console.log(`  avg latency: ${result.avgMs.toFixed(2)} ms`)
    console.log(`  throughput:  ${result.throughput.toFixed(2)} requests/sec`)
    console.log()
  }
  
  // Summary
  console.log('Summary')
  console.log('=======')
  console.log('Concurrency | p50 (ms) | p95 (ms) | throughput (req/s)')
  console.log('----------- | -------- | -------- | -----------------')
  for (const concurrency of [1, 4, 8]) {
    const r = results[concurrency]
    console.log(`${concurrency.toString().padEnd(11)} | ${r.p50Ms.toFixed(2).padEnd(8)} | ${r.p95Ms.toFixed(2).padEnd(8)} | ${r.throughput.toFixed(2)}`)
  }
  
  console.log('\nBenchmark complete. Recommendation:')
  if (results[1].p50Ms < 50) {
    console.log('- Current latency is acceptable, skip-heuristics not required')
  } else {
    console.log('- Consider adding skip-heuristics for short non-triggering text')
  }
}

void main()
