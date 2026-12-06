/**
 * Story linter: static analysis for story data.
 * Checks for unreachable beats, goals never paid off, and forbidden outcome conflicts.
 */

import { type Story, type StoryBeat } from './schema.js'

/**
 * Linter result for a single check.
 */
export interface LinterIssue {
  id: string
  category: 'unreachable-beat' | 'goal-not-paid-off' | 'forbidden-conflict'
  severity: 'warning' | 'error'
  message: string
  beatId?: string
}

/**
 * Check if a beat is reachable in the story flow.
 * In a linear story (beats in order), all beats should be reachable.
 * This check verifies the beats array is not empty and has proper structure.
 */
export function checkUnreachableBeats(story: Story): LinterIssue[] {
  const issues: LinterIssue[] = []

  if (story.beats.length === 0) {
    issues.push({
      id: 'no-beats',
      category: 'unreachable-beat',
      severity: 'error',
      message: 'Story has no beats - all content is unreachable',
    })
    return issues
  }

  // Check for duplicate beat IDs
  const seenIds = new Set<string>()
  for (const beat of story.beats) {
    if (seenIds.has(beat.id)) {
      issues.push({
        id: `duplicate-beat-${beat.id}`,
        category: 'unreachable-beat',
        severity: 'error',
        message: `Beat ID "${beat.id}" is duplicated - subsequent beats will be unreachable`,
        beatId: beat.id,
      })
    }
    seenIds.add(beat.id)
  }

  // Check for empty beats (no text)
  for (const beat of story.beats) {
    if (!beat.text || beat.text.trim().length === 0) {
      issues.push({
        id: `empty-beat-${beat.id}`,
        category: 'unreachable-beat',
        severity: 'warning',
        message: `Beat "${beat.id}" has no text content`,
        beatId: beat.id,
      })
    }
  }

  return issues
}

/**
 * Check if the story goal can be achieved given the beats and forbidden outcomes.
 * A goal is "paid off" if it's possible to reach it through the story flow.
 */
export function checkGoalPaidOff(story: Story): LinterIssue[] {
  const issues: LinterIssue[] = []

  if (!story.goal || story.goal.trim().length === 0) {
    issues.push({
      id: 'no-goal',
      category: 'goal-not-paid-off',
      severity: 'error',
      message: 'Story has no goal defined',
    })
    return issues
  }

  // Check if forbidden outcomes contradict the goal
  // If the goal is "achieve X" and forbidden outcomes include "do not achieve X", it's a conflict
  const goalLower = story.goal.toLowerCase()
  const forbiddenOutcomes = story.forbiddenOutcomes || []

  for (const forbidden of forbiddenOutcomes) {
    const forbiddenLower = forbidden.toLowerCase()

    // Check if forbidden outcome directly contradicts the goal
    const contradictionPatterns = [
      /^do not (.+)$/,
      /^avoid (.+)$/,
      /^never (.+)$/,
      /^do not (\w+) the (.+)$/i,
    ]

    for (const pattern of contradictionPatterns) {
      const match = forbiddenLower.match(pattern)
      if (match) {
        const action = match[1]
        // Check if the goal contains the opposite action
        if (goalLower.includes(action)) {
          issues.push({
            id: `forbidden-contradicts-goal-${forbidden.toLowerCase()}`,
            category: 'goal-not-paid-off',
            severity: 'error',
            message: `Forbidden outcome "${forbidden}" contradicts the goal "${story.goal}"`,
          })
        }
      }
    }
  }

  // Check if any beat directly addresses the goal
  const goalKeywords = story.goal
    .split(/[\s,]+/)
    .map(w => w.toLowerCase())
    .filter(w => w.length > 3)

  let goalKeywordsFound = false
  for (const beat of story.beats) {
    const beatTextLower = beat.text.toLowerCase()
    for (const keyword of goalKeywords) {
      if (beatTextLower.includes(keyword.toLowerCase())) {
        goalKeywordsFound = true
        break
      }
    }
    if (goalKeywordsFound) break
  }

  // If no keywords from the goal appear in any beat, flag it as a potential issue
  if (!goalKeywordsFound && goalKeywords.length > 0) {
    issues.push({
      id: 'goal-not-addressed',
      category: 'goal-not-paid-off',
      severity: 'warning',
      message: `Goal "${story.goal}" may not be addressed in any beat - consider adding content that resolves it`,
    })
  }

  return issues
}

/**
 * Check for conflicts between the story goal and forbidden outcomes.
 * A conflict exists if achieving the goal would necessarily violate a forbidden outcome.
 */
export function checkForbiddenOutcomes(story: Story): LinterIssue[] {
  const issues: LinterIssue[] = []

  const forbiddenOutcomes = story.forbiddenOutcomes || []
  const goal = story.goal

  if (forbiddenOutcomes.length === 0) {
    return issues // No forbidden outcomes to check
  }

  // Normalize for comparison
  const goalNormalized = goal?.toLowerCase().replace(/[.,!?'"]+/g, '')
  const forbiddenNormalized = forbiddenOutcomes.map(f => f.toLowerCase().replace(/[.,!?'"]+/g, ''))

  // Check for direct contradictions
  for (const forbidden of forbiddenNormalized) {
    if (goalNormalized) {
      // Check if forbidden implies negation of goal
      if (
        forbidden.includes('do not') ||
        forbidden.includes('avoid') ||
        forbidden.includes('never') ||
        forbidden.includes('cannot') ||
        forbidden.includes('must not')
      ) {
        // Extract what should be avoided
        const avoidPattern = /(do not|avoid|never|cannot|must not) (.+)$/
        const match = forbidden.match(avoidPattern)
        if (match) {
          const avoidedAction = match[2]
          if (goalNormalized.includes(avoidedAction)) {
            issues.push({
              id: `forbidden-contradiction-${forbidden.replace(/\s+/g, '-').substring(0, 50)}`,
              category: 'forbidden-conflict',
              severity: 'error',
              message: `Forbidden outcome "${story.forbiddenOutcomes?.find(f => f.toLowerCase() === forbidden)}" conflicts with goal "${goal}"`,
            })
          }
        }
      }

      // Check if goal implies something that's forbidden
      if (forbidden.includes(goalNormalized)) {
        issues.push({
          id: `goal-implies-forbidden-${forbidden.replace(/\s+/g, '-').substring(0, 50)}`,
          category: 'forbidden-conflict',
          severity: 'warning',
          message: `Goal "${goal}" may lead to forbidden outcome "${story.forbiddenOutcomes?.find(f => f.toLowerCase() === forbidden)}"`,
        })
      }
    }
  }

  // Check if forbidden outcomes are mutually contradictory
  for (let i = 0; i < forbiddenNormalized.length; i++) {
    for (let j = i + 1; j < forbiddenNormalized.length; j++) {
      const f1 = forbiddenNormalized[i]
      const f2 = forbiddenNormalized[j]

      // Check if one is the negation of the other
      if (f1.includes('do not') && f2.includes(f1.replace('do not ', '').replace('do not ', ''))) {
        issues.push({
          id: `forbidden-conflict-${i}-${j}`,
          category: 'forbidden-conflict',
          severity: 'error',
          message: `Forbidden outcomes "${story.forbiddenOutcomes![i]}" and "${story.forbiddenOutcomes![j]}" may be contradictory`,
        })
      }
    }
  }

  return issues
}

/**
 * Run all linter checks on a story and return all issues found.
 */
export function lintStory(story: Story): LinterIssue[] {
  const allIssues: LinterIssue[] = []

  // Run all checks
  allIssues.push(...checkUnreachableBeats(story))
  allIssues.push(...checkGoalPaidOff(story))
  allIssues.push(...checkForbiddenOutcomes(story))

  return allIssues
}

/**
 * Run all linter checks on a collection of stories.
 */
export function lintStoryCollection(storyCollection: { stories: Story[] }): {
  total: number
  valid: number
  invalid: number
  issues: Map<string, LinterIssue[]>
} {
  const issues = new Map<string, LinterIssue[]>()
  let valid = 0
  let invalid = 0

  for (const story of storyCollection.stories) {
    const storyIssues = lintStory(story)
    issues.set(story.id, storyIssues)

    if (storyIssues.length === 0) {
      valid++
    } else {
      invalid++
    }
  }

  return { total: storyCollection.stories.length, valid, invalid, issues }
}
