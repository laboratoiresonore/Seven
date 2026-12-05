/**
 * Story checkpoint system - validates scenes against expected goals and forbidden outcomes.
 *
 * Uses Seven's SceneBeat structure to define checkpoints:
 * - beat id: unique identifier for the checkpoint
 * - required goal state: what must be true for the checkpoint to pass
 * - forbidden outcomes: what must NOT happen for the checkpoint to pass
 *
 * The checker replays a transcript against the checkpoints and reports pass/fail.
 */

import type { SceneBeat } from '@shared/types'
import type { StorySession } from '@shared/story'

export type CheckpointStatus = 'pending' | 'pass' | 'fail' | 'skip'

export interface CheckpointResult {
  beatId: string
  status: CheckpointStatus
  reason?: string
  passedGoal?: boolean
  forbiddenViolations?: string[]
}

export interface StoryCheckpoint {
  beatId: string
  title: string
  requiredGoal: string
  forbiddenOutcomes: string[]
  description?: string
}

export interface CheckpointStore {
  checkpoints: StoryCheckpoint[]
  results: Map<string, CheckpointResult>
}

export function createCheckpointStore(checkpoints: StoryCheckpoint[]): CheckpointStore {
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

export function replayTranscript(
  transcript: string[],
  store: CheckpointStore
): CheckpointStore {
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

export function checkTurn(
  turnIndex: number,
  turnText: string,
  checkpoint: StoryCheckpoint
): CheckpointResult {
  const violations: string[] = []
  for (const forbidden of checkpoint.forbiddenOutcomes) {
    if (matchesForbiddenOutcome(turnText, forbidden)) {
      violations.push(forbidden)
    }
  }

  if (violations.length > 0) {
    return {
      beatId: checkpoint.beatId,
      status: 'fail',
      reason: `Forbidden outcome triggered: ${violations.join(', ')}`,
      passedGoal: false,
      forbiddenViolations: violations,
    }
  }

  const passedGoal = matchesGoal(turnText, checkpoint.requiredGoal)

  return {
    beatId: checkpoint.beatId,
    status: passedGoal ? 'pass' : 'fail',
    reason: passedGoal ? 'Required goal achieved' : `Required goal not met: ${checkpoint.requiredGoal}`,
    passedGoal,
    forbiddenViolations: undefined,
  }
}

export function buildCheckpointsFromSession(session: StorySession): StoryCheckpoint[] {
  const checkpoints: StoryCheckpoint[] = []
  const beatPattern = /\[beat:\s*(.+?)\](.*?)(?=\[beat:|$)/gis
  const beatMatches = [...session.notes.matchAll(beatPattern)]

  if (beatMatches.length > 0) {
    for (let i = 0; i < beatMatches.length; i++) {
      const [_, beatName, content] = beatMatches[i]
      const beatId = beatName.toLowerCase().replace(/\s+/g, '_').trim() || `beat_${i + 1}`
      const goalMatch = content.match(/(must|should|need to)\s+([^.!?]+)/i)
      const requiredGoal = goalMatch ? goalMatch[2].trim() : `Complete beat: ${beatName}`
      const forbiddenMatches = [...content.matchAll(/(must not|do not|never)\s+([^.!?]+)/gi)]
      const forbiddenOutcomes = forbiddenMatches.map(m => m[2].trim())
      checkpoints.push({
        beatId,
        title: beatName,
        requiredGoal,
        forbiddenOutcomes,
        description: content.trim(),
      })
    }
  } else {
    const goal = session.notes.trim() || 'Complete the session successfully'
    checkpoints.push({
      beatId: 'main',
      title: session.title || 'Main Objective',
      requiredGoal: goal,
      forbiddenOutcomes: [],
      description: session.notes,
    })
  }

  return checkpoints
}

export function exportCheckpointData(store: CheckpointStore): string {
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
