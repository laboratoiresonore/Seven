import fs from 'node:fs'
import path from 'node:path'
import { stdin as stdinStream } from 'node:process'
import { parseArgs } from 'node:util'
import { load } from 'js-yaml'
import { createInterface } from 'node:readline'

/**
 * Story checkpoint runner - replays transcripts against checkpoints
 * Exit codes:
 *   0 = all checkpoints passed
 *   1 = at least one checkpoint failed
 *   2 = usage error (missing args, invalid file, etc.)
 *   3 = runtime error (e.g., parsing failed)
 */

const USAGE = `Usage: npx tsx scripts/story-check.ts [options] <checkpoint-yaml|checkpoint-json> <transcript.txt>

Options:
  --json           Output results as JSON (for CI)
  --quiet          Suppress human-readable output
  --help           Show this help text

Examples:
  npx tsx scripts/story-check.ts story-checkpoints.yaml story-transcript.txt
  npx tsx scripts/story-check.ts --json checkpoints.json transcript.txt
  cat transcript.txt | npx tsx scripts/story-check.ts checkpoints.json -
`

interface Checkpoint {
  beatId: string
  title: string
  requiredGoal: string
  forbiddenOutcomes: string[]
  description?: string
}

interface CheckpointStore {
  checkpoints: Checkpoint[]
  results: Map<string, CheckpointResult>
}

interface CheckpointResult {
  beatId: string
  status: 'pending' | 'pass' | 'fail' | 'skip'
  reason?: string
  passedGoal?: boolean
  forbiddenViolations?: string[]
}

function createCheckpointStore(checkpoints: Checkpoint[]): CheckpointStore {
  const results = new Map<string, CheckpointResult>()
  for (const cp of checkpoints) {
    results.set(cp.beatId, {
      beatId: cp.beatId,
      status: 'pending',
      passedGoal: undefined,
      forbiddenViolations: undefined,
    })
  }
  return { checkpoints, results }
}

function matchesForbiddenOutcome(text: string, forbidden: string): boolean {
  return text.toLowerCase().includes(forbidden.toLowerCase())
}

function matchesGoal(text: string, goal: string): boolean {
  return text.toLowerCase().includes(goal.toLowerCase())
}

function replayTranscript(transcript: string[], store: CheckpointStore): CheckpointStore {
  const results = new Map(store.results)

  for (let i = 0; i < store.checkpoints.length; i++) {
    const checkpoint = store.checkpoints[i]
    const result = results.get(checkpoint.beatId)
    if (!result || result.status !== 'pending') continue

    const turnText = transcript[i] ?? ''
    const combinedText = transcript.slice(Math.max(0, i - 1), i + 1).join(' ')

    const violations: string[] = []
    for (const forbidden of checkpoint.forbiddenOutcomes) {
      if (matchesForbiddenOutcome(turnText, forbidden) || matchesForbiddenOutcome(combinedText, forbidden)) {
        violations.push(forbidden)
      }
    }

    if (violations.length > 0) {
      results.set(checkpoint.beatId, {
        beatId: checkpoint.beatId,
        status: 'fail',
        reason: `Forbidden outcome triggered: ${violations.join(', ')}`,
        passedGoal: false,
        forbiddenViolations: violations,
      })
      continue
    }

    const passedGoal = matchesGoal(turnText, checkpoint.requiredGoal) || matchesGoal(combinedText, checkpoint.requiredGoal)

    results.set(checkpoint.beatId, {
      beatId: checkpoint.beatId,
      status: passedGoal ? 'pass' : 'fail',
      reason: passedGoal ? 'Required goal achieved' : `Required goal not met: ${checkpoint.requiredGoal}`,
      passedGoal: passedGoal,
      forbiddenViolations: passedGoal ? undefined : undefined,
    })
  }

  return { ...store, results }
}

function exportCheckpointData(store: CheckpointStore): string {
  const exportData = {
    checkpoints: store.checkpoints,
    results: Object.fromEntries(store.results.entries()),
    summary: {
      total: store.checkpoints.length,
      passed: [...store.results.values()].filter(r => r.status === 'pass').length,
      failed: [...store.results.values()].filter(r => r.status === 'fail').length,
      pending: [...store.results.values()].filter(r => r.status === 'pending').length,
    },
  }
  return JSON.stringify(exportData, null, 2)
}

function parseCli(): { checkpointFile: string; transcriptFile: string; jsonOutput: boolean; quiet: boolean } {
  const { values, positionals } = parseArgs({
    options: {
      json: { type: 'boolean', default: false },
      quiet: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  })

  if (values.help) {
    console.log(USAGE)
    process.exit(0)
  }

  if (positionals.length < 2) {
    console.error(USAGE)
    process.exit(2)
  }

  return {
    checkpointFile: positionals[0],
    transcriptFile: positionals[1],
    jsonOutput: values.json ?? false,
    quiet: values.quiet ?? false,
  }
}

function loadCheckpointFile(filePath: string): { checkpoints: Checkpoint[] } {
  const ext = filePath === '-' ? path.extname(filePath).toLowerCase() : path.extname(filePath).toLowerCase()
  let content: string

  try {
    if (filePath === '-') {
      content = readFromStdin()
    } else {
      content = fs.readFileSync(filePath, 'utf8')
    }
  } catch (err) {
    throw new Error(`Failed to read checkpoint file: ${(err as Error).message}`)
  }

  let data: unknown
  if (ext === '.json') {
    try {
      data = JSON.parse(content)
    } catch (err) {
      throw new Error(`Invalid JSON in checkpoint file: ${(err as Error).message}`)
    }
  } else {
    // Load YAML for non-JSON files
    try {
      data = load(content)
    } catch (err) {
      throw new Error(`Could not parse checkpoint file as YAML: ${(err as Error).message}`)
    }
  }

  // Try to interpret as Story schema first (has beats array)
  if (data && Array.isArray(data.beats)) {
    const checkpoints: Checkpoint[] = []
    for (const beat of data.beats) {
      checkpoints.push({
        beatId: beat.id,
        title: beat.title || `Beat ${beat.id}`,
        requiredGoal: beat.goal || '',
        forbiddenOutcomes: beat.forbiddenOutcomes || [],
        description: beat.notes || '',
      })
    }
    return { checkpoints }
  }

  // Manual checkpoint format: { checkpoints: [...] }
  if (data && Array.isArray(data.checkpoints)) {
    return { checkpoints: data.checkpoints as Checkpoint[] }
  }

  throw new Error('Checkpoint file must contain either a Story (with beats) or { checkpoints: [...] }')
}

function loadTranscript(filePath: string): string[] {
  if (filePath === '-') {
    const content = readFromStdin()
    // Split by newlines, filter empty lines
    return content.split(/\r?\n/).filter(line => line.trim() !== '')
  }

  try {
    const content = fs.readFileSync(filePath, 'utf8')
    // Split by newlines, filter empty lines
    return content.split(/\r?\n/).filter(line => line.trim() !== '')
  } catch (err) {
    throw new Error(`Failed to read transcript file: ${(err as Error).message}`)
  }
}

function readFromStdin(): string {
  let content = ''
  const rl = createInterface({
    input: stdinStream,
    terminal: false,
  })

  rl.on('line', (line) => {
    content += line + '\n'
  })

  return new Promise((resolve, reject) => {
    rl.on('close', () => {
      resolve(content)
    })
    rl.on('error', (err) => {
      reject(err)
    })
  })
}

async function main(): Promise<void> {
  const args = parseCli()

  try {
    const { checkpoints } = await loadCheckpointFile(args.checkpointFile)

    if (checkpoints.length === 0) {
      console.error('No checkpoints found')
      process.exit(2)
    }

    const transcript = await loadTranscript(args.transcriptFile)

    const store = createCheckpointStore(checkpoints)
    const resultStore = replayTranscript(transcript, store)

    const summary = summarizeResults(resultStore.results)

    if (!args.quiet && !args.jsonOutput) {
      console.log(`\n=== Checkpoint Results ===`)
      console.log(`Total: ${summary.total}, Passed: ${summary.passed}, Failed: ${summary.failed}, Pending: ${summary.pending}`)

      for (const checkpoint of checkpoints) {
        const result = resultStore.results.get(checkpoint.beatId)
        if (!result) continue

        const icon = result.status === 'pass' ? '✓' : result.status === 'fail' ? '✗' : '?'
        console.log(`  ${icon} ${checkpoint.beatId}: ${checkpoint.title}`)
        if (result.status === 'fail' && result.reason) {
          console.log(`      ${result.reason}`)
        }
      }
    }

    if (args.jsonOutput) {
      const output = exportCheckpointData(resultStore)
      console.log(output)
    }

    // Exit code: 0 if all passed, 1 if any failed, 2 if any pending (missing turns)
    if (summary.pending > 0) {
      process.exit(2)
    } else if (summary.failed > 0) {
      process.exit(1)
    } else {
      process.exit(0)
    }
  } catch (err) {
    console.error(`Error: ${(err as Error).message}`)
    process.exit(3)
  }
}

void main()
