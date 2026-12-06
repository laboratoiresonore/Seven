import type { Story, StoryBeat } from './schema.js'

/**
 * Linter issues detected in story data.
 */
export interface LinterIssue {
  /** Unique identifier for this issue type */
  code: string
  /** Severity: 'error' or 'warning' */
  severity: 'error' | 'warning'
  /** Human-readable description */
  message: string
  /** Optional path to the problematic element */
  path?: string
  /** Optional detailed context */
  details?: string
}

/**
 * Linter result containing issues found in a story.
 */
export interface StoryLinterResult {
  storyId: string
  isValid: boolean
  issues: LinterIssue[]
}

/**
 * Static analysis over story data to detect:
 * - unreachable beats (beats that can't be reached because a forbidden outcome would trigger before)
 * - goals never paid off (stories where the goal condition can never be met)
 * - forbidden outcome conflicts (multiple conflicting forbidden outcomes or overlap with goal)
 */
export class StoryLinter {
  /**
   * Analyze a single story for issues.
   */
  analyze(story: Story): StoryLinterResult {
    const issues: LinterIssue[] = []

    // Check forbidden outcomes
    issues.push(...this.checkForbiddenOutcomes(story))

    // Check goal conflicts with forbidden outcomes
    issues.push(...this.checkGoalVsForbidden(story))

    // Check beat path analysis for unreachable beats
    issues.push(...this.checkBeatReachability(story))

    // Check for missing or problematic beat structure
    issues.push(...this.checkBeatStructure(story))

    return {
      storyId: story.id,
      isValid: issues.length === 0,
      issues,
    }
  }

  /**
   * Check for forbidden outcome conflicts (duplicate or contradictory entries).
   */
  private checkForbiddenOutcomes(story: Story): LinterIssue[] {
    const issues: LinterIssue[] = []
    const { forbiddenOutcomes } = story

    if (!forbiddenOutcomes || forbiddenOutcomes.length === 0) {
      return issues
    }

    // Check for duplicates
    const seen = new Set<string>()
    for (const outcome of forbiddenOutcomes) {
      const normalized = outcome.toLowerCase().trim()
      if (seen.has(normalized)) {
        issues.push({
          code: 'FORBIDDEN_DUPLICATE',
          severity: 'warning',
          message: `Duplicate forbidden outcome: "${outcome}"`,
          path: 'forbiddenOutcomes',
          details: `This forbidden outcome appears multiple times in the list.`,
        })
      }
      seen.add(normalized)
    }

    // Check for overly broad forbidden outcomes that would make the story impossible
    for (const outcome of forbiddenOutcomes) {
      const lower = outcome.toLowerCase()
      if (this.isOverlyBroadForbiddenOutcome(lower)) {
        issues.push({
          code: 'FORBIDDEN_TOO_BROAD',
          severity: 'error',
          message: `Forbidden outcome is too broad: "${outcome}"`,
          path: 'forbiddenOutcomes',
          details: `This outcome may prevent the story from being completable. Consider being more specific.`,
        })
      }
    }

    return issues
  }

  /**
   * Check if goal and forbidden outcomes conflict (goal requires doing something forbidden outcomes prevent).
   */
  private checkGoalVsForbidden(story: Story): LinterIssue[] {
    const issues: LinterIssue[] = []
    const { goal, forbiddenOutcomes } = story

    if (!goal) {
      issues.push({
        code: 'MISSING_GOAL',
        severity: 'error',
        message: 'Story has no goal defined',
        path: 'goal',
        details: 'Every story should have a clear goal for the player to pursue.',
      })
      return issues
    }

    if (!forbiddenOutcomes || forbiddenOutcomes.length === 0) {
      return issues
    }

    const goalLower = goal.toLowerCase()
    const goalKeywords = this.extractKeywords(goalLower)

    for (const forbidden of forbiddenOutcomes) {
      const forbiddenLower = forbidden.toLowerCase()
      const forbiddenKeywords = this.extractKeywords(forbiddenLower)

      // Check if goal keywords conflict with forbidden keywords
      const conflicts = goalKeywords.filter(k => forbiddenKeywords.includes(k))
      if (conflicts.length > 0) {
        issues.push({
          code: 'GOAL_FORBIDDEN_CONFLICT',
          severity: 'error',
          message: `Goal conflicts with forbidden outcome: "${forbidden}"`,
          path: 'forbiddenOutcomes',
          details: `Goal contains "${conflicts.join(', ')}" which may conflict with this forbidden outcome.`,
        })
      }
    }

    return issues
  }

  /**
   * Check beat reachability - detect beats that can never be reached.
   */
  private checkBeatReachability(story: Story): LinterIssue[] {
    const issues: LinterIssue[] = []
    const { beats, forbiddenOutcomes, goal } = story

    if (!beats || beats.length === 0) {
      issues.push({
        code: 'NO_BEATS',
        severity: 'error',
        message: 'Story has no beats defined',
        path: 'beats',
        details: 'A story needs at least one beat to convey narrative.',
      })
      return issues
    }

    if (!goal && !forbiddenOutcomes) {
      // No constraints - all beats are reachable by default
      return issues
    }

    // For each beat, check if there's a path through previous beats that could lead to it
    // This is a simplified analysis - in practice, this would need full graph traversal
    // but for the basic story format (linear beats), we can check:
    // 1. Are there beats after a forbidden outcome that could never be reached?
    // 2. Are there beats before the goal that should come after?

    const goalKeywords = goal ? this.extractKeywords(goal.toLowerCase()) : []

    // Check if any beat mentions forbidden outcomes before reaching the goal
    let foundGoalBeat = false
    for (let i = 0; i < beats.length; i++) {
      const beat = beats[i]
      const beatText = beat.text.toLowerCase()

      // Check if this beat describes achieving the goal
      if (goalKeywords.length > 0) {
        const hasGoalKeywords = goalKeywords.some(k => beatText.includes(k))
        if (hasGoalKeywords) {
          foundGoalBeat = true

          // Check if there are beats AFTER this beat (implying more content after goal)
          if (i < beats.length - 1) {
            issues.push({
              code: 'GOAL_EARLY',
              severity: 'warning',
              message: `Goal achieved at beat ${i + 1} but story continues`,
              path: `beats[${i}].id`,
              details: `The story appears to end at this beat but continues with ${beats.length - i - 1} more beats.`,
            })
          }
          break
        }
      }
    }

    if (!foundGoalBeat && goalKeywords.length > 0) {
      issues.push({
        code: 'GOAL_NOT_PAIID',
        severity: 'error',
        message: `Goal may never be paid off`,
        path: 'goal',
        details: `The story doesn't appear to have a beat that describes achieving "${goal}"`,
      })
    }

    // Check for beats after forbidden outcomes (these would be unreachable)
    if (forbiddenOutcomes) {
      for (const forbidden of forbiddenOutcomes) {
        const forbiddenLower = forbidden.toLowerCase()
        let foundForbiddenBeat = false
        let foundBeatsAfter = false

        for (let i = 0; i < beats.length; i++) {
          const beatText = beats[i].text.toLowerCase()

          if (beatText.includes(forbiddenLower) || this.isForbiddenMentioned(beatText, forbidden)) {
            foundForbiddenBeat = true

            // Check if there are beats after this one
            if (i < beats.length - 1) {
              foundBeatsAfter = true
              issues.push({
                code: 'UNREACHABLE_BEAT',
                severity: 'warning',
                message: `Forbidden outcome may prevent subsequent beats from being reached`,
                path: `beats[${i}].id`,
                details: `Beat "${beats[i].id}" mentions "${forbidden}" and there are ${beats.length - i - 1} beats after it that may never be reached.`,
              })
            }
            break
          }
        }

        // Check if forbidden outcome exists but no beat mentions it (meaning it could happen at any time)
        if (!foundForbiddenBeat) {
          issues.push({
            code: 'UNREACHABLE_AFTER_FORBIDDEN',
            severity: 'warning',
            message: `Forbidden outcome "${forbidden}" may be triggered at any time`,
            path: 'forbiddenOutcomes',
            details: `This forbidden outcome could be triggered at any point, potentially making all subsequent beats unreachable.`,
          })
        }
      }
    }

    return issues
  }

  /**
   * Check basic beat structure for common issues.
   */
  private checkBeatStructure(story: Story): LinterIssue[] {
    const issues: LinterIssue[] = []
    const { beats } = story

    if (!beats || beats.length === 0) {
      return issues
    }

    // Check for empty beats
    for (let i = 0; i < beats.length; i++) {
      const beat = beats[i]
      if (!beat.id || beat.id.trim() === '') {
        issues.push({
          code: 'EMPTY_BEAT_ID',
          severity: 'error',
          message: 'Beat has no ID',
          path: `beats[${i}].id`,
          details: `Each beat must have a unique identifier.`,
        })
      }

      if (!beat.text || beat.text.trim() === '') {
        issues.push({
          code: 'EMPTY_BEAT_TEXT',
          severity: 'error',
          message: `Beat ${beat.id} has no text`,
          path: `beats[${i}].text`,
          details: `Each beat must have narrative text.`,
        })
      }

      // Check for very short beats that might be incomplete
      if (beat.text && beat.text.length < 10) {
        issues.push({
          code: 'BEAT_TOO_SHORT',
          severity: 'warning',
          message: `Beat ${beat.id} is very short`,
          path: `beats[${i}].text`,
          details: `This beat has only ${beat.text.length} characters. Consider expanding the narrative.`,
        })
      }
    }

    // Check for duplicate beat IDs
    const seenBeatIds = new Set<string>()
    for (let i = 0; i < beats.length; i++) {
      const beat = beats[i]
      if (seenBeatIds.has(beat.id)) {
        issues.push({
          code: 'DUPLICATE_BEAT_ID',
          severity: 'error',
          message: `Duplicate beat ID: "${beat.id}"`,
          path: `beats[${i}].id`,
          details: `Beat IDs must be unique within a story.`,
        })
      }
      seenBeatIds.add(beat.id)
    }

    // Check for inconsistent beat structure
    const firstBeat = beats[0]
    if (firstBeat && firstBeat.text.length < 50) {
      issues.push({
        code: 'WEAK_OPENING',
        severity: 'warning',
        message: 'First beat is very short',
        path: 'beats[0].text',
        details: `The story opening is only ${firstBeat.text.length} characters. Consider a stronger hook.`,
      })
    }

    return issues
  }

  /**
   * Extract keywords from a string, filtering out common words.
   */
  private extractKeywords(text: string): string[] {
    const commonWords = new Set([
      'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare',
      'ought', 'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by',
      'from', 'as', 'into', 'through', 'during', 'before', 'after', 'above',
      'below', 'between', 'under', 'again', 'further', 'then', 'once', 'here',
      'there', 'when', 'where', 'why', 'how', 'all', 'each', 'few', 'more',
      'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own',
      'same', 'so', 'than', 'too', 'very', 's', 't', 'can', 'just', 'don',
      'now', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her',
      'us', 'them', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'what',
      'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'am', 'being',
    ])
    const words = text
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !commonWords.has(w))
    return Array.from(new Set(words))
  }

  /**
   * Check if an outcome is overly broad (would make the story essentially impossible).
   */
  private isOverlyBroadForbiddenOutcome(outcome: string): boolean {
    const broadPhrases = [
      /fail/i,
      /failure/i,
      /lose/i,
      /die/i,
      /demon/i,
      /bad\W*ending/i,
      /wrong\W*choice/i,
      /never/i,
      /always/i,
      /everything/i,
      /nothing/i,
    ]
    return broadPhrases.some(re => re.test(outcome))
  }

  /**
   * Check if a forbidden outcome is likely mentioned in text.
   */
  private isForbiddenMentioned(text: string, forbidden: string): boolean {
    const textLower = text.toLowerCase()
    const forbiddenWords = forbidden.toLowerCase().split(/\s+/).filter(w => w.length >= 4)

    // Check if at least half of the significant words appear in the text
    const matches = forbiddenWords.filter(w => textLower.includes(w))
    return matches.length >= Math.ceil(forbiddenWords.length / 2)
  }
}

/**
 * Analyze multiple stories and return aggregated results.
 */
export function analyzeStories(stories: Story[]): StoryLinterResult[] {
  const linter = new StoryLinter()
  return stories.map(story => linter.analyze(story))
}

/**
 * Lint a single story and throw if there are errors (useful for CI/CD).
 */
export function lintStoryOrThrow(story: Story): StoryLinterResult {
  const result = analyzeStories([story])[0]
  if (!result.isValid) {
    throw new StoryLinterError(result)
  }
  return result
}

/**
 * Error class for linter failures.
 */
export class StoryLinterError extends Error {
  public readonly result: StoryLinterResult

  constructor(result: StoryLinterResult) {
    const messages = result.issues.map(i => `[${i.severity.toUpperCase()}] ${i.code}: ${i.message}`).join('\n  ')
    super(`Story linting failed with ${result.issues.length} issues:\n  ${messages}`)
    this.result = result
  }
}
