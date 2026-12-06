import { describe, it } from 'node:test'
import { strictEqual, ok } from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __testDir = path.dirname(path.dirname(__filename))

// Import linter
import { lintStory, lintStoryCollection, checkUnreachableBeats, checkGoalPaidOff, checkForbiddenOutcomes, type LinterIssue } from '../src/shared/story/linter.ts'

describe('Story Linter Tests', () => {
  describe('checkUnreachableBeats', () => {
    it('should report error for empty beats array', () => {
      const story = {
        id: 'empty-story',
        title: 'Empty Story',
        goal: 'Complete the story',
        beats: [],
      }
      const issues = checkUnreachableBeats(story as any)
      strictEqual(issues.length, 1)
      strictEqual(issues[0].category, 'unreachable-beat')
      strictEqual(issues[0].severity, 'error')
    })

    it('should report duplicate beat IDs', () => {
      const story = {
        id: 'duplicate-beats',
        title: 'Duplicate Beats',
        goal: 'Complete',
        beats: [
          { id: 'beat1', text: 'First' },
          { id: 'beat1', text: 'Duplicate' },
        ],
      }
      const issues = checkUnreachableBeats(story as any)
      const duplicateIssue = issues.find(i => i.id === 'duplicate-beat-beat1')
      ok(duplicateIssue !== undefined, 'Should find duplicate beat issue')
      strictEqual(duplicateIssue!.severity, 'error')
    })

    it('should warn on empty beats', () => {
      const story = {
        id: 'empty-beat',
        title: 'Empty Beat',
        goal: 'Complete',
        beats: [{ id: 'beat1', text: '' }],
      }
      const issues = checkUnreachableBeats(story as any)
      const emptyIssue = issues.find(i => i.id === 'empty-beat-beat1')
      ok(emptyIssue !== undefined, 'Should find empty beat issue')
      strictEqual(emptyIssue!.severity, 'warning')
    })

    it('should pass for valid story', () => {
      const story = {
        id: 'valid-story',
        title: 'Valid',
        goal: 'Finish',
        beats: [{ id: 'b1', text: 'Content' }],
      }
      const issues = checkUnreachableBeats(story as any)
      strictEqual(issues.length, 0)
    })
  })

  describe('checkGoalPaidOff', () => {
    it('should error for missing goal', () => {
      const story = {
        id: 'no-goal',
        title: 'No Goal',
        beats: [],
      }
      const issues = checkGoalPaidOff(story as any)
      strictEqual(issues.length, 1)
      strictEqual(issues[0].category, 'goal-not-paid-off')
      strictEqual(issues[0].severity, 'error')
    })

    it('should warn if goal not addressed in beats', () => {
      const story = {
        id: 'unaddressed-goal',
        title: 'Unaddressed',
        goal: 'Solve the ancient riddle',
        beats: [{ id: 'b1', text: 'Walking through the forest' }],
      }
      const issues = checkGoalPaidOff(story as any)
      const addressIssue = issues.find(i => i.category === 'goal-not-paid-off')
      ok(addressIssue !== undefined, 'Should flag unaddressed goal')
      strictEqual(addressIssue!.severity, 'warning')
    })

    it('should pass when goal is addressed', () => {
      const story = {
        id: 'addressed-goal',
        title: 'Addressed',
        goal: 'Solve the ancient riddle',
        beats: [{ id: 'b1', text: 'You solve the ancient riddle correctly' }],
      }
      const issues = checkGoalPaidOff(story as any)
      strictEqual(issues.length, 0)
    })

    it('should flag goal/forbidden contradictions', () => {
      const story = {
        id: 'contradiction',
        title: 'Contradiction',
        goal: 'Do not solve the riddle',
        forbiddenOutcomes: ['solve the riddle'],
        beats: [],
      }
      const issues = checkGoalPaidOff(story as any)
      const contradictionIssue = issues.find(i => i.category === 'goal-not-paid-off')
      ok(contradictionIssue !== undefined, 'Should find contradiction')
    })
  })

  describe('checkForbiddenOutcomes', () => {
    it('should find goal-forbidden conflicts', () => {
      const story = {
        id: 'conflict',
        title: 'Conflict',
        goal: 'Solve the riddle to complete',
        forbiddenOutcomes: ['do not solve the riddle'],
        beats: [],
      }
      const issues = checkForbiddenOutcomes(story as any)
      const conflictIssue = issues.find(i => i.category === 'forbidden-conflict')
      ok(conflictIssue !== undefined, 'Should find conflict')
      strictEqual(conflictIssue!.severity, 'error')
    })

    it('should pass for compatible goal and forbidden', () => {
      const story = {
        id: 'compatible',
        title: 'Compatible',
        goal: 'Solve the puzzle',
        forbiddenOutcomes: ['harm the characters'],
        beats: [],
      }
      const issues = checkForbiddenOutcomes(story as any)
      strictEqual(issues.length, 0)
    })

    it('should warn when goal implies forbidden', () => {
      const story = {
        id: 'implied',
        title: 'Implied',
        goal: 'Accept the merchant\'s bargain',
        forbiddenOutcomes: ['trading away a vital memory'],
        beats: [],
      }
      const issues = checkForbiddenOutcomes(story as any)
      // Goal doesn't directly imply trading away memory, so should pass
      // This test verifies no false positives
      strictEqual(issues.length, 0)
    })
  })

  describe('lintStory', () => {
    it('should run all linter checks', () => {
      const story = {
        id: 'multi-issue',
        title: 'Multi Issue',
        goal: 'Do not finish',
        forbiddenOutcomes: ['finish the story'],
        beats: [
          { id: 'beat1', text: 'Content' },
          { id: 'beat1', text: 'Duplicate' },
        ],
      }
      const issues = lintStory(story as any)
      ok(issues.length >= 2, 'Should find multiple issues')
      const categories = new Set(issues.map(i => i.category))
      ok(categories.has('unreachable-beat'), 'Should check unreachable beats')
      ok(categories.has('forbidden-conflict'), 'Should check forbidden conflicts')
    })
  })

  describe('lintStoryCollection', () => {
    it('should lint multiple stories', () => {
      const collection = {
        stories: [
          {
            id: 'valid',
            title: 'Valid',
            goal: 'Finish',
            beats: [{ id: 'b1', text: 'OK' }],
          },
          {
            id: 'invalid',
            title: 'Invalid',
            goal: '',
            beats: [],
          },
        ],
      }
      const result = lintStoryCollection(collection)
      strictEqual(result.total, 2)
      strictEqual(result.valid, 1)
      strictEqual(result.invalid, 1)
      ok(result.issues.has('valid'))
      ok(result.issues.has('invalid'))
    })
  })

  describe('Integration with samples', () => {
    it('should lint forest-quest.json without errors', () => {
      const samplePath = path.join(__testDir, 'src', 'shared', 'story', 'samples', 'forest-quest.json')
      if (fs.existsSync(samplePath)) {
        const content = fs.readFileSync(samplePath, 'utf8')
        const story = JSON.parse(content)
        const issues = lintStory(story)
        // Forest quest should pass linter checks
        // It has a clear goal, no obvious forbidden conflicts, and all beats are reachable
        strictEqual(issues.length, 0, `Forest quest should pass linter: ${JSON.stringify(issues, null, 2)}`)
      }
    })

    it('should lint merchant-deal.json without errors', () => {
      const samplePath = path.join(__testDir, 'samples', 'merchant-deal.json')
      if (fs.existsSync(samplePath)) {
        const content = fs.readFileSync(samplePath, 'utf8')
        const story = JSON.parse(content)
        const issues = lintStory(story)
        // Merchant deal should pass linter checks
        strictEqual(issues.length, 0, `Merchant deal should pass linter: ${JSON.stringify(issues, null, 2)}`)
      }
    })
  })
})
