import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import type { Quest, QuestStats } from './quests-impl.js'
import { QUEST_TYPES, QUEST_STATUS, createQuest, updateObjective, completeQuest, failQuest, abandonQuest, getTrackedQuest, setTracking, getQuestPromptInjection, calculateStats, getActiveQuests, getCompletedQuests, getFailedQuests, getAbandonedQuests } from './quests-impl.js'

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    private quests: Quest[] = []
    private stats: QuestStats = { totalCompleted: 0, totalAbandoned: 0, totalFailed: 0, totalObjectivesCompleted: 0 }

    async init(): Promise<void> {
      // Load from persistent storage
      const storageFile = this.files.exists('storage.json') ? this.files.readText('storage.json') : '{}'
      const storage = JSON.parse(storageFile) as { activeQuests?: Quest[]; completedQuests?: Quest[]; failedQuests?: Quest[]; stats?: QuestStats }

      this.quests = storage.activeQuests ?? []
      this.stats = storage.stats ?? { totalCompleted: 0, totalAbandoned: 0, totalFailed: 0, totalObjectivesCompleted: 0 }
    }

    private save(): void {
      // Save state to storage.json
      const storage = {
        activeQuests: this.quests,
        completedQuests: getCompletedQuests(this.quests),
        failedQuests: getFailedQuests(this.quests),
        stats: this.stats
      }
      this.files.writeText('storage.json', JSON.stringify(storage, null, 2))
    }

    private load(): void {
      const storageFile = this.files.exists('storage.json') ? this.files.readText('storage.json') : '{}'
      const storage = JSON.parse(storageFile) as { activeQuests?: Quest[]; completedQuests?: Quest[]; failedQuests?: Quest[]; stats?: QuestStats }

      this.quests = storage.activeQuests ?? []
      this.stats = storage.stats ?? { totalCompleted: 0, totalAbandoned: 0, totalFailed: 0, totalObjectivesCompleted: 0 }
    }

    define(tools: { add(tool: ToolDef): void }): void {
      const add = (name: string, description: string, properties: Record<string, unknown>, execute: (params: Record<string, unknown>) => string) =>
        tools.add({
          name,
          group: 'quests',
          needsWorkspace: false,
          description,
          params: { type: 'object', properties } as ToolDef['params'],
          execute: async (params) => execute(params)
        })

      // List all quests
      add(
        'quest_list',
        'List all quests (active, completed, failed, abandoned) with summary stats',
        {
          status: {
            type: 'string',
            enum: ['all', 'active', 'completed', 'failed', 'abandoned'],
            description: 'Filter by status; "all" returns everything'
          }
        },
        (params) => {
          this.load()
          const status = params.status as string
          const filtered = status === 'all'
            ? this.quests
            : status === 'active'
              ? getActiveQuests(this.quests)
              : status === 'completed'
                ? getCompletedQuests(this.quests)
                : status === 'failed'
                  ? getFailedQuests(this.quests)
                  : getAbandonedQuests(this.quests)

          const stats = calculateStats(this.quests)

          let output = `Quests (${filtered.length} total):\n`
          for (const quest of filtered) {
            const typeConfig = QUEST_TYPES[quest.type]
            const statusConfig = QUEST_STATUS[quest.status]
            output += `- ${quest.id}: "${quest.title}" [${typeConfig.label}] - ${statusConfig.label} (${Math.round(quest.progress)}%)\n`
            if (quest.objectives.length > 0) {
              const completed = quest.objectives.filter(o => o.completed).length
              output += `  Objectives: ${completed}/${quest.objectives.length} completed\n`
            }
          }
          output += `\nStats: ${stats.totalCompleted} completed, ${stats.totalAbandoned} abandoned, ${stats.totalFailed} failed, ${stats.totalObjectivesCompleted} objectives`
          return output
        }
      )

      // Start a new quest
      add(
        'quest_start',
        'Create a new quest with title, optional giver, description, type, objectives, and rewards',
        {
          title: { type: 'string', description: 'Quest title (required)' },
          giver: { type: 'string', description: 'Quest giver NPC name or character' },
          description: { type: 'string', description: 'Quest description' },
          type: {
            type: 'string',
            enum: Object.keys(QUEST_TYPES),
            description: 'Quest type (main, side, character, exploration, challenge, secret)'
          },
          objectives: {
            type: 'array',
            items: { type: 'object', properties: { text: { type: 'string' } } },
            description: 'Array of objectives with text'
          },
          rewards: { type: 'string', description: 'Quest reward description' },
          deadline: { type: 'string', description: 'Story-time deadline (e.g., "by next full moon")' }
        },
        (params) => {
          this.load()
          const quest = createQuest(
            sdk.params.str(params, 'title'),
            sdk.params.optStr(params, 'giver') ?? undefined,
            sdk.params.optStr(params, 'description') ?? undefined,
            (params.type as keyof typeof QUEST_TYPES) ?? 'side',
            params.objectives as { text: string }[] ?? [],
            sdk.params.optStr(params, 'rewards') ?? undefined,
            sdk.params.optStr(params, 'deadline') ?? undefined
          )
          this.quests.push(quest)
          this.save()
          return `Quest created: ${quest.title} (${quest.id})`
        }
      )

      // Update an objective
      add(
        'quest_update_objective',
        'Mark an objective as completed or incomplete',
        {
          quest_id: { type: 'string', description: 'Quest ID' },
          objective_id: { type: 'string', description: 'Objective ID' },
          completed: { type: 'boolean', description: 'Whether the objective is completed' }
        },
        (params) => {
          this.load()
          const quest = this.quests.find(q => q.id === sdk.params.str(params, 'quest_id'))
          if (!quest) throw new sdk.ToolError(`Quest ${params.quest_id} not found`)

          updateObjective(quest, sdk.params.str(params, 'objective_id'), sdk.params.optBool(params, 'completed') ?? false)
          this.save()
          return `Objective ${params.objective_id} marked ${params.completed ? 'completed' : 'incomplete'}`
        }
      )

      // Complete a quest
      add(
        'quest_complete',
        'Complete a quest (mark all objectives as done)',
        {
          quest_id: { type: 'string', description: 'Quest ID' }
        },
        (params) => {
          this.load()
          const quest = this.quests.find(q => q.id === sdk.params.str(params, 'quest_id'))
          if (!quest) throw new sdk.ToolError(`Quest ${params.quest_id} not found`)

          completeQuest(quest)
          this.save()
          return `Quest completed: ${quest.title}`
        }
      )

      // Fail a quest
      add(
        'quest_fail',
        'Fail a quest (mark as failed)',
        {
          quest_id: { type: 'string', description: 'Quest ID' }
        },
        (params) => {
          this.load()
          const quest = this.quests.find(q => q.id === sdk.params.str(params, 'quest_id'))
          if (!quest) throw new sdk.ToolError(`Quest ${params.quest_id} not found`)

          failQuest(quest)
          this.save()
          return `Quest failed: ${quest.title}`
        }
      )

      // Abandon a quest
      add(
        'quest_abandon',
        'Abandon a quest (mark as abandoned)',
        {
          quest_id: { type: 'string', description: 'Quest ID' }
        },
        (params) => {
          this.load()
          const quest = this.quests.find(q => q.id === sdk.params.str(params, 'quest_id'))
          if (!quest) throw new sdk.ToolError(`Quest ${params.quest_id} not found`)

          abandonQuest(quest)
          this.save()
          return `Quest abandoned: ${quest.title}`
        }
      )

      // Get tracked quest
      add(
        'quest_get_tracked',
        'Get the currently tracked quest (or first active quest)',
        {},
        () => {
          this.load()
          const tracked = getTrackedQuest(this.quests)
          if (!tracked) return 'No active quest'
          const typeConfig = QUEST_TYPES[tracked.type]
          return `Tracked quest: "${tracked.title}" [${typeConfig.label}] - ${Math.round(tracked.progress)}% complete`
        }
      )

      // Set tracking
      add(
        'quest_set_tracking',
        'Set a quest as tracked (pinned), clearing any previously tracked quest',
        {
          quest_id: { type: 'string', description: 'Quest ID to track' }
        },
        (params) => {
          this.load()
          const quest = this.quests.find(q => q.id === sdk.params.str(params, 'quest_id'))
          if (!quest) throw new sdk.ToolError(`Quest ${params.quest_id} not found`)

          // Clear any existing tracking
          this.quests.forEach(q => q.tracking = false)
          setTracking(quest, true)
          this.save()
          return `Quest is now tracked: ${quest.title}`
        }
      )

      // Get quest prompt injection
      add(
        'quest_get_injection',
        'Get the current quest prompt injection for the AI',
        {},
        () => {
          this.load()
          return getQuestPromptInjection(this.quests)
        }
      )

      // Get quest stats
      add(
        'quest_get_stats',
        'Get quest statistics summary',
        {},
        () => {
          this.load()
          const stats = calculateStats(this.quests)
          return `Completed: ${stats.totalCompleted}, Abandoned: ${stats.totalAbandoned}, Failed: ${stats.totalFailed}, Objectives completed: ${stats.totalObjectivesCompleted}`
        }
      )
    }
  }

export default factory
