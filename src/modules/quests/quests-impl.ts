import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'

// Quest types and status definitions
export const QUEST_TYPES = {
  main: { icon: 'fa-crown', label: 'Main Quest', description: 'Primary story objectives' },
  side: { icon: 'fa-scroll', label: 'Side Quest', description: 'Optional adventures' },
  character: { icon: 'fa-user-friends', label: 'Character Quest', description: 'Character-focused objectives' },
  exploration: { icon: 'fa-compass', label: 'Exploration', description: 'Discovery objectives' },
  challenge: { icon: 'fa-trophy', label: 'Challenge', description: 'Difficult optional tasks' },
  secret: { icon: 'fa-mask', label: 'Secret Quest', description: 'Hidden objectives' }
}

export const QUEST_STATUS = {
  active: { label: 'Active', icon: 'fa-circle' },
  tracking: { label: 'Tracking', icon: 'fa-star' },
  completed: { label: 'Completed', icon: 'fa-check-circle' },
  failed: { label: 'Failed', icon: 'fa-times-circle' },
  abandoned: { label: 'Abandoned', icon: 'fa-minus-circle' }
} as const

// Quest data model
export interface QuestObjective {
  id: string
  text: string
  completed: boolean
  completedAt?: string
}

export interface Quest {
  id: string
  title: string
  giver?: string
  description?: string
  type: keyof typeof QUEST_TYPES
  objectives: QuestObjective[]
  status: keyof typeof QUEST_STATUS
  rewards?: string
  createdAt: string
  completedAt?: string
  abandonedAt?: string
  failedAt?: string
  progress: number
  deadline?: string // story time deadline
  tracking: boolean
}

// Quest statistics (stored in ModuleStorage)
export interface QuestStats {
  totalCompleted: number
  totalAbandoned: number
  totalFailed: number
  totalObjectivesCompleted: number
}

// Persistence file names
const QUESTS_FILE = 'quests.json'
const STATS_FILE = 'stats.json'

// Storage keys
const STORAGE_QUESTS = 'activeQuests'
const STORAGE_COMPLETED = 'completedQuests'
const STORAGE_FAILED = 'failedQuests'
const STORAGE_STATS = 'stats'

/**
 * Create a new quest ID
 */
function generateQuestId(): string {
  const timestamp = Date.now()
  const random = Math.random().toString(36).substr(2, 6)
  return `quest_${timestamp}_${random}`
}

/**
 * Create a new objective ID
 */
function generateObjectiveId(index: number): string {
  return `obj_${index}`
}

/**
 * Calculate quest progress percentage
 */
function calculateProgress(objectives: QuestObjective[]): number {
  if (objectives.length === 0) return 0
  const completedCount = objectives.filter(o => o.completed).length
  return (completedCount / objectives.length) * 100
}

/**
 * Load quests from storage
 */
function loadQuests(questsFile: string): Quest[] {
  try {
    if (!questsFile || !questsFile.length) return []
    // Note: In a real Seven environment, this would use ModuleFiles
    // For now, this is a placeholder - actual implementation uses the SDK
    return JSON.parse(questsFile) as Quest[]
  } catch {
    return []
  }
}

/**
 * Load stats from storage
 */
function loadStats(statsFile: string): QuestStats {
  try {
    if (!statsFile || !statsFile.length) {
      return { totalCompleted: 0, totalAbandoned: 0, totalFailed: 0, totalObjectivesCompleted: 0 }
    }
    const stats = JSON.parse(statsFile) as QuestStats
    return {
      totalCompleted: stats.totalCompleted ?? 0,
      totalAbandoned: stats.totalAbandoned ?? 0,
      totalFailed: stats.totalFailed ?? 0,
      totalObjectivesCompleted: stats.totalObjectivesCompleted ?? 0
    }
  } catch {
    return { totalCompleted: 0, totalAbandoned: 0, totalFailed: 0, totalObjectivesCompleted: 0 }
  }
}

/**
 * Save quests to storage
 */
function saveQuests(quests: Quest[]): string {
  return JSON.stringify(quests, null, 2)
}

/**
 * Save stats to storage
 */
function saveStats(stats: QuestStats): string {
  return JSON.stringify(stats, null, 2)
}

/**
 * Create a new quest
 */
export function createQuest(
  title: string,
  giver?: string,
  description?: string,
  type: keyof typeof QUEST_TYPES = 'side',
  objectives: { text: string }[] = [],
  rewards?: string,
  deadline?: string
): Quest {
  const quest: Quest = {
    id: generateQuestId(),
    title: title.trim(),
    giver: giver?.trim(),
    description: description?.trim(),
    type,
    objectives: objectives.map((obj, i) => ({
      id: generateObjectiveId(i),
      text: obj.text.trim(),
      completed: false
    })),
    status: 'active',
    rewards: rewards?.trim(),
    createdAt: new Date().toISOString(),
    progress: 0,
    tracking: false
  }

  if (deadline) {
    quest.deadline = deadline.trim()
  }

  return quest
}

/**
 * Update an objective's completion status
 */
export function updateObjective(
  quest: Quest,
  objectiveId: string,
  completed: boolean
): Quest {
  const objective = quest.objectives.find(o => o.id === objectiveId)
  if (!objective) {
    throw new Error(`Objective ${objectiveId} not found in quest ${quest.id}`)
  }

  objective.completed = completed
  objective.completedAt = completed ? new Date().toISOString() : undefined

  quest.progress = calculateProgress(quest.objectives)

  // Auto-complete quest if all objectives are done
  if (completed && quest.objectives.every(o => o.completed)) {
    quest.status = 'completed'
    quest.completedAt = new Date().toISOString()
    quest.progress = 100
  }

  return quest
}

/**
 * Complete a quest (mark all objectives as done)
 */
export function completeQuest(quest: Quest): Quest {
  quest.objectives.forEach(obj => {
    obj.completed = true
    obj.completedAt = obj.completedAt ?? new Date().toISOString()
  })
  quest.status = 'completed'
  quest.completedAt = new Date().toISOString()
  quest.progress = 100
  return quest
}

/**
 * Fail a quest
 */
export function failQuest(quest: Quest): Quest {
  quest.status = 'failed'
  quest.failedAt = new Date().toISOString()
  return quest
}

/**
 * Abandon a quest
 */
export function abandonQuest(quest: Quest): Quest {
  quest.status = 'abandoned'
  quest.abandonedAt = new Date().toISOString()
  return quest
}

/**
 * Set quest as tracking (pinned)
 */
export function setTracking(quest: Quest, tracking: boolean, quests?: Quest[]): Quest {
  if (tracking) {
    quest.tracking = true
    // Clear tracking on other quests if list provided
    if (quests) {
      quests.forEach(q => {
        if (q !== quest) q.tracking = false
      })
    }
  } else {
    quest.tracking = false
  }
  return quest
}

/**
 * Get the tracked quest (or first active quest if none tracked)
 */
export function getTrackedQuest(quests: Quest[]): Quest | null {
  const tracked = quests.find(q => q.tracking)
  return tracked ?? null
}

/**
 * Generate prompt injection text for active quest
 */
export function getQuestPromptInjection(quests: Quest[]): string {
  const tracked = getTrackedQuest(quests)
  if (!tracked) return ''

  const nextObjective = tracked.objectives.find(o => !o.completed)
  let injection = `\n[ACTIVE QUEST: ${tracked.title}`
  if (nextObjective) {
    injection += ` - Current objective: ${nextObjective.text}`
  }
  injection += `. Progress: ${Math.round(tracked.progress)}%]\n`
  return injection
}

/**
 * Get active quests (not completed, failed, or abandoned)
 */
export function getActiveQuests(quests: Quest[]): Quest[] {
  return quests.filter(q => q.status === 'active' || q.status === 'tracking')
}

/**
 * Get completed quests
 */
export function getCompletedQuests(quests: Quest[]): Quest[] {
  return quests.filter(q => q.status === 'completed')
}

/**
 * Get failed quests
 */
export function getFailedQuests(quests: Quest[]): Quest[] {
  return quests.filter(q => q.status === 'failed')
}

/**
 * Get abandoned quests
 */
export function getAbandonedQuests(quests: Quest[]): Quest[] {
  return quests.filter(q => q.status === 'abandoned')
}

/**
 * Get quest by ID
 */
export function getQuestById(quests: Quest[], questId: string): Quest | null {
  return quests.find(q => q.id === questId) ?? null
}

/**
 * Remove a quest from the list
 */
export function removeQuest(quests: Quest[], questId: string): Quest[] {
  return quests.filter(q => q.id !== questId)
}

/**
 * Calculate total stats from quests
 */
export function calculateStats(quests: Quest[]): QuestStats {
  let completedCount = 0
  let abandonedCount = 0
  let failedCount = 0
  let objectivesCompleted = 0

  for (const quest of quests) {
    if (quest.status === 'completed') {
      completedCount++
      objectivesCompleted += quest.objectives.filter(o => o.completed).length
    } else if (quest.status === 'abandoned') {
      abandonedCount++
    } else if (quest.status === 'failed') {
      failedCount++
    }
  }

  return {
    totalCompleted: completedCount,
    totalAbandoned: abandonedCount,
    totalFailed: failedCount,
    totalObjectivesCompleted: objectivesCompleted
  }
}

// Module factory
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
          execute: async (params) => {
            // Check Weaver Care pause state - block tools while paused
            if (this.sdk.data.get('weaverCare', 'isPaused', false) === true) {
              throw new sdk.ToolError('Quest tools are blocked while the session is paused for Tier 2 safety')
            }
            return execute(params)
          }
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
            sdk.params.optStr(params, 'giver'),
            sdk.params.optStr(params, 'description'),
            (params.type as keyof typeof QUEST_TYPES) ?? 'side',
            params.objectives as { text: string }[] ?? [],
            sdk.params.optStr(params, 'rewards'),
            sdk.params.optStr(params, 'deadline')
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

          const updated = updateObjective(quest, sdk.params.str(params, 'objective_id'), sdk.params.bool(params, 'completed'))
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
