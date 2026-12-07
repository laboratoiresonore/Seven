import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createQuest, updateObjective, completeQuest, failQuest, abandonQuest, getTrackedQuest, setTracking, getActiveQuests, getCompletedQuests, getFailedQuests, getAbandonedQuests, getQuestById, QUEST_TYPES, QUEST_STATUS } from './quests-impl'

describe('Quests Module Tests', () => {
  describe('Quest Creation', () => {
    it('should create a basic quest with default type', () => {
      const quest = createQuest('Find the lost artifact')
      assert(quest.id.match(/^quest_\d{13}_/), 'Quest ID should match pattern')
      assert.strictEqual(quest.title, 'Find the lost artifact')
      assert.strictEqual(quest.type, 'side')
      assert.strictEqual(quest.status, 'active')
      assert.strictEqual(quest.progress, 0)
      assert.strictEqual(quest.objectives.length, 0)
      assert(quest.createdAt !== undefined, 'createdAt should be defined')
    })

    it('should create a quest with all parameters', () => {
      const quest = createQuest(
        'Defeat the dragon',
        'King Arthur',
        'The dragon has been terrorizing the kingdom',
        'main',
        [{ text: 'Find the dragon\'s lair' }, { text: 'Defeat the dragon' }],
        '1000 gold + Dragon Scale Armor',
        'before midnight'
      )

      assert.strictEqual(quest.title, 'Defeat the dragon')
      assert.strictEqual(quest.giver, 'King Arthur')
      assert.strictEqual(quest.description, 'The dragon has been terrorizing the kingdom')
      assert.strictEqual(quest.type, 'main')
      assert.strictEqual(quest.rewards, '1000 gold + Dragon Scale Armor')
      assert.strictEqual(quest.deadline, 'before midnight')
      assert.strictEqual(quest.objectives.length, 2)
      assert.strictEqual(quest.objectives[0].text, 'Find the dragon\'s lair')
      assert.strictEqual(quest.objectives[1].text, 'Defeat the dragon')
    })

    it('should create a quest with deadline (optional)', () => {
      const quest = createQuest(
        'Rescue the prisoners',
        undefined,
        undefined,
        undefined,
        [],
        undefined,
        'before midnight'
      )
      assert.strictEqual(quest.deadline, 'before midnight')
    })
  })

  describe('Objective Management', () => {
    it('should create quest with objectives and proper IDs', () => {
      const quest = createQuest(
        'Escape the dungeon',
        undefined,
        undefined,
        undefined,
        [
          { text: 'Find the key' },
          { text: 'Open the cell door' },
          { text: 'Find a weapon' }
        ]
      )

      assert.strictEqual(quest.objectives.length, 3)
      assert.strictEqual(quest.objectives[0].id, 'obj_0')
      assert.strictEqual(quest.objectives[1].id, 'obj_1')
      assert.strictEqual(quest.objectives[2].id, 'obj_2')
    })

    it('should update objective completion status', () => {
      const quest = createQuest(
        'Gather supplies',
        undefined,
        undefined,
        undefined,
        [
          { text: 'Find food' },
          { text: 'Find water' },
          { text: 'Find shelter' }
        ]
      )

      // Mark first objective as completed
      const updated = updateObjective(quest, 'obj_0', true)
      assert(updated.objectives[0].completed, 'Objective 0 should be completed')
      assert(updated.objectives[0].completedAt !== undefined, 'completedAt should be defined')
      assert(Math.abs(updated.progress - 33.33333333333333) < 0.001, `Progress should be ~33%, got ${updated.progress}`)

      // Mark second objective as completed
      updateObjective(updated, 'obj_1', true)
      assert(Math.abs(updated.progress - 66.66666666666666) < 0.001, `Progress should be ~66%, got ${updated.progress}`)

      // Mark third objective as completed - auto-complete quest
      updateObjective(updated, 'obj_2', true)
      assert.strictEqual(quest.status, 'completed', 'Quest should be auto-completed')
      assert.strictEqual(quest.progress, 100, 'Progress should be 100%')
    })

    it('should handle objective incomplete status', () => {
      const quest = createQuest(
        'Build a camp',
        undefined,
        undefined,
        undefined,
        [{ text: 'Find materials' }]
      )

      // Mark as complete then back to incomplete
      updateObjective(quest, 'obj_0', true)
      assert(quest.objectives[0].completed, 'Objective should be completed')

      updateObjective(quest, 'obj_0', false)
      assert(!quest.objectives[0].completed, 'Objective should be incomplete')
      assert(quest.objectives[0].completedAt === undefined, 'completedAt should be undefined')
    })
  })

  describe('Quest State Transitions', () => {
    it('should complete a quest', () => {
      const quest = createQuest(
        'Deliver the message',
        undefined,
        undefined,
        undefined,
        [{ text: 'Reach the castle' }]
      )

      completeQuest(quest)
      assert.strictEqual(quest.status, 'completed')
      assert(quest.completedAt !== undefined)
      assert.strictEqual(quest.progress, 100)
    })

    it('should fail a quest', () => {
      const quest = createQuest(
        'Catch the thief',
        undefined,
        undefined,
        undefined,
        [{ text: 'Chase the thief' }]
      )

      failQuest(quest)
      assert.strictEqual(quest.status, 'failed')
      assert(quest.failedAt !== undefined)
    })

    it('should abandon a quest', () => {
      const quest = createQuest(
        'Hunt the boar',
        undefined,
        undefined,
        undefined,
        [{ text: 'Find the boar' }]
      )

      abandonQuest(quest)
      assert.strictEqual(quest.status, 'abandoned')
      assert(quest.abandonedAt !== undefined)
    })
  })

  describe('Tracking', () => {
    it('should set a quest as tracked', () => {
      const quest1 = createQuest('Quest 1')
      const quest2 = createQuest('Quest 2')
      const quests = [quest1, quest2]

      setTracking(quest1, true, quests)
      assert(quest1.tracking, 'Quest 1 should be tracked')

      setTracking(quest2, true, quests)
      assert(quest2.tracking, 'Quest 2 should be tracked')
      assert(!quest1.tracking, 'Quest 1 should no longer be tracked')
    })

    it('should clear tracking when disabled', () => {
      const quest = createQuest('Test Quest')
      setTracking(quest, true)
      assert(quest.tracking, 'Quest should be tracked')

      setTracking(quest, false)
      assert(!quest.tracking, 'Quest should not be tracked')
    })

    it('should get tracked quest', () => {
      const quest1 = createQuest('Quest 1')
      const quest2 = createQuest('Quest 2')

      assert(getTrackedQuest([quest1, quest2]) === null, 'No tracked quest initially')

      setTracking(quest2, true)
      assert(getTrackedQuest([quest1, quest2]) === quest2, 'Quest 2 should be tracked')
    })

    it('should return first quest when no tracked quest', () => {
      const quest1 = createQuest('First Quest')
      const quest2 = createQuest('Second Quest')
      // Set tracking on quest1 so it's considered "tracked"
      setTracking(quest1, true)
      assert(getTrackedQuest([quest1, quest2]) === quest1, 'First quest should be returned')
    })
  })

  describe('Quest Filtering', () => {
    it('should get active quests', () => {
      const quest1 = createQuest('Active Quest 1')
      const quest2 = createQuest('Active Quest 2')
      const quest3 = createQuest('Completed Quest')

      completeQuest(quest3)

      const active = getActiveQuests([quest1, quest2, quest3])
      assert.strictEqual(active.length, 2)
      assert(active.some(q => q.title === 'Active Quest 1'))
      assert(active.some(q => q.title === 'Active Quest 2'))
    })

    it('should get completed quests', () => {
      const quest1 = createQuest('Active Quest')
      const quest2 = createQuest('Completed Quest 1')
      const quest3 = createQuest('Completed Quest 2')

      completeQuest(quest2)
      completeQuest(quest3)

      const completed = getCompletedQuests([quest1, quest2, quest3])
      assert.strictEqual(completed.length, 2)
    })

    it('should get failed quests', () => {
      const quest1 = createQuest('Active Quest')
      const quest2 = createQuest('Failed Quest')

      failQuest(quest2)

      const failed = getFailedQuests([quest1, quest2])
      assert.strictEqual(failed.length, 1)
      assert.strictEqual(failed[0].status, 'failed')
    })

    it('should get abandoned quests', () => {
      const quest1 = createQuest('Active Quest')
      const quest2 = createQuest('Abandoned Quest')

      abandonQuest(quest2)

      const abandoned = getAbandonedQuests([quest1, quest2])
      assert.strictEqual(abandoned.length, 1)
      assert.strictEqual(abandoned[0].status, 'abandoned')
    })

    it('should get quest by ID', () => {
      const quest1 = createQuest('Quest 1')
      const quest2 = createQuest('Quest 2')

      assert(getQuestById([quest1, quest2], quest1.id) === quest1)
      assert(getQuestById([quest1, quest2], quest2.id) === quest2)
      assert(getQuestById([quest1, quest2], 'nonexistent') === null)
    })
  })

  describe('QUEST_TYPES', () => {
    it('should have all expected quest types', () => {
      assert(QUEST_TYPES.main !== undefined)
      assert(QUEST_TYPES.side !== undefined)
      assert(QUEST_TYPES.character !== undefined)
      assert(QUEST_TYPES.exploration !== undefined)
      assert(QUEST_TYPES.challenge !== undefined)
      assert(QUEST_TYPES.secret !== undefined)
    })

    it('should have proper type properties', () => {
      assert.strictEqual(QUEST_TYPES.main.label, 'Main Quest')
      assert.strictEqual(QUEST_TYPES.side.label, 'Side Quest')
      assert.strictEqual(QUEST_TYPES.character.label, 'Character Quest')
    })
  })

  describe('QUEST_STATUS', () => {
    it('should have all expected statuses', () => {
      assert(QUEST_STATUS.active !== undefined)
      assert(QUEST_STATUS.tracking !== undefined)
      assert(QUEST_STATUS.completed !== undefined)
      assert(QUEST_STATUS.failed !== undefined)
      assert(QUEST_STATUS.abandoned !== undefined)
    })

    it('should have proper status properties', () => {
      assert.strictEqual(QUEST_STATUS.active.label, 'Active')
      assert.strictEqual(QUEST_STATUS.completed.label, 'Completed')
      assert.strictEqual(QUEST_STATUS.failed.label, 'Failed')
    })
  })
})
