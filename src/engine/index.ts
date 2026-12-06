import { stripRef, toId } from '@shared/ids'
import { PLACE_TYPE_KEY, worldLink } from '@shared/world'
import { cleanElements } from '@shared/chatElements'
import { allRepos, getRepo, saveRepo } from './library/repos'
import { guideModules, guideText, moduleGuidePreview } from './chat/context'
import { identity } from './user/identity'
import { places } from './user/places'
import { HUB_TOKEN, hubFileInfo, hubFiles, hubRepoFacts, searchHub } from './model/hub'
import { downloads } from './model/downloads'
import { serviceKeys } from './model/keys'
import { getSheet, saveSheet, setSheetFaction, setSheetImage, sheetIds } from './library/sheets'
import { putRelation, relationBacks } from './library/relationsHeld'
import { customCommands } from './commands/custom'
import type { EngineRequestName, EngineRequests, EngineWireRequest, Events } from '@shared/protocol'
import { agentSheets, type AgentProfile, type CompanionRole, type DownloadItem, type ImageModelConfig, type ModelKind } from '@shared/types'
import { missingRecipeSlots, resolveImageArchSpec } from '@shared/imageModels'
import { ModelRegistry } from './model/registry'
import { ModelHost } from './model/host'
import { ImageHost } from './image/host'
import { imageHistory } from './image/history'
import { setImageRuntime } from './image/runtime'
import { llamaLimits, serverBuild, serverDevices } from './model/server/install'
import { Packs } from './packs'
import { appFolder, machineRoot } from './install/paths'
import { PARAMS } from './model/params'
import { modelTraitSet } from '@shared/modelParams'
import { ModelRoutes } from './model/server/modelRoutes'
import { memoryServer } from './mind/embedder'
import { notFound } from '@shared/errors'
import { AgentRegistry } from './agents/registry'
import { agentPreset, agentPresets } from './agents/presets'
import { SessionStore, sliceOwner } from './sessions/store'
import { ChatRunner } from './chat/runner'
import { UiRequests } from './ui/requests'
import { DEFAULT_RULES, PermissionStore } from './permissions/rules'
import { CheckpointStore } from './checkpoints/store'
import { detectShell } from './tools/shell'
import { data } from './data/hub'
import { saveFolders } from './data/saveFolders'
import { placeAnswer, placeFile, placeIn, placeRows } from './data/placement'
import { importToLibrary } from './data/importing'
import { EXERCISES_FORMAT, WORKOUTS_FORMAT, workout } from './workout/store'
import { createSlideshow, saveSlideshow } from './library/slideshows'
import { registerWorkoutExport } from './workout/export'
import { buildExport, describeExport } from './exporting/registry'
import { registerEntryExports } from './exporting/entry'
import { scripts } from './python/scripts'
import { themes } from './themes/store'
import { avatars } from './avatars/store'
import { storyRuns } from './stories'
import { piperSpeak, piperVoices } from './tts'
import { creditsEvents, listAttributions, registerCoreAttributions } from './credits'
import './sources/builtin'
import { LLAMA_SERVER } from './install/helpers/llamaServer'
import { SD_SERVER, sdServerLimits } from './install/helpers/sdServer'
import { installEvents } from './install/events'
import { installState, freeSpace } from './install/state'
import { listHelpers } from './install/registry'
import { refreshReleases, choiceViews } from './install/releases'
import { install, cancelJob } from './install/job'
import { activate, addExisting, onActivated, removeVersion, verifyVersion } from './install/versions'
import { change as changeInstall } from './install/store'
import { setupCommands } from './commands/builtin'
import { commandInfo, commandsFor, runCommand } from './commands/registry'
import type { Ambience, AmbienceCue, Theme } from '@shared/theme'
import type { Avatar } from '@shared/avatars'
import { tags as tagStore } from './library/tags'
import { setGuideSource, specialPages, USER, allKinds, clearKind, kindInfo, removeEntry, renameEntry, duplicateEntry, rollText, drawEntry, drawableEntries, previewEntry, find as libraryFind, overview as libraryOverview, resolveEntry, partView, timelineRows, describeEvent, resolveRoutineEntry, entryInside, kindOfPageType, entryExists } from './library/kinds'
import { contextPrefs } from './chat/prefs'
import { modules } from './modules/registry'
import { setAgentAccess } from './agents/access'
import { setToolsFolderCheck } from './tools/workspace'
import { setPrivateKey, vaultEvents } from './util/secure'
import { installStarterPacks } from './portability/starterPacks'
import { clearIndexes } from './util/dirIndex'
import { checkFiles, migrate, vaultStatus } from './vault'
import { minds } from './mind/store'
import { endLeftovers, reportChildren } from './model/server/children'
import { styles } from './mind/styles'
import { setupReasoner } from './mind/reason'
import { setupProbe } from './probe/probe'
import { player } from './player'
import { setSessionAccess } from './sessions/access'
import { ChatSearch } from './search'
import { linkedFolders } from './folders/store'
import { reminders } from './reminders/store'
import { exportToFolder } from './library/folderExport'
import { syncModuleKinds } from './library/moduleKinds'
import { ApiChat, apiProbe, apiTest, listRemoteModels } from './model/apiChat'
import { timeline } from './timeline/store'
import { routines } from './routines/store'
import { observeData } from './timeline/record'
import { WEB_LOG } from './weblog'
import { readLines } from './util/fs'
import type { WebLogEntry } from '@shared/types'
import type { Backdrop, ChatBackdrops, PanelItem, StatsSummary, TodoList, Toolset } from '@shared/types'
import { panel } from './panel/store'
import { boardView } from './present/places'
import { backdrops } from './backdrops'
import { clearStats, summarize } from './turnstats'
import { worlds } from './worlds/store'
import { copyWorldItems, listWorldTransferables } from './worlds/transfer'
import { importMap } from './maps/importMap'
import { ensureDefaultMapTileset } from './maps/defaultTileset'
import { maps } from './maps/store'
import { mapListing, mapWithPlace } from './maps/usage'
import { rollDecision, rollFor } from './actions'
import { cleanAction } from '@shared/actions'
import { cleanDecision } from '@shared/decisions'
import { addCard, addSet, deckOf, setDeckOwner, swapCards, takeCard } from './cards/decks'
import { cleanDeckOwner, cleanSwap, hasSwap } from '@shared/cardDecks'
import { entryField, entryFields, resolveIncludes } from './library/includes'
import { mapReaders } from './maps/mapReaders'
import { visitorsOf, whoIsHere } from './worlds/presence'
import { worldEvents } from './worlds/events'
import './worlds/eventPart'
import './worlds/placePart'
import './worlds/factionPart'
import './worlds/knowledgePart'
import './worlds/npcPart'
import { npcs } from './worlds/npcs'
import { stampNpcs } from './worlds/npcStamp'
import { navigatePlace } from './worlds/placeNav'
import { hitMapObjectWithAbility, openContainerState, transferContainerLoot, unlockContainerState } from './worlds/objects'
import { applyWorldMutations } from './worlds/mutations'
import { rollStoryScrollCheck, storyboards } from './worlds/storyboards'
import { conveneDiplomaticSummit, decrees, enactCouncilDecree } from './worlds/commandTable'
import {
  copyNpcToSheet,
  copySheetToNpc,
  hasSaveNpcOverrides,
  promoteNpcToSheet,
  resetNpcInSave,
  writeNpcToTemplate
} from './worlds/npcLifecycle'
import { actorLink } from '@shared/worldNpcs'
import './effects/acts/event'
import { backupConversions, pendingConversions, runConversions } from './conversions'
import { journalAction, watchJourneys } from './worlds/journeys'
import { toolsets } from './toolsets/store'
import { skills } from './skills'
import { setBrowserOpener, setChatNudge, setViewNotifier } from './modules/sdk'
import { setBindingResolver } from './worlds/ops'
import { characterBinding, destinations, moveCharacter, placeCharacter, removeCharacter, whereabouts, worldOfSheet } from './worlds/members'
import { chatWorld, sheetsOutside } from './worlds/chatWorld'
import type { ChatMessage, ModuleInfo } from '@shared/types'
import os from 'node:os'
import path from 'node:path'
import { board } from './board/store'
import { errorCode } from '@shared/errors'
import { carryDescribe, carryOpen, carryPeek, carrySave } from './carry'
import { portabilityDescribeKind, portabilityEstimate, portabilityExport, portabilityImport, portabilityMarkdown, portabilityPeek } from './portability'
import { agentFolders, liveFolder, removeFolderTree } from './agents/folders'
import { currentActor } from './timeline/actor'
import { compendium } from '../modules/dnd/compendium'
import { gameDefs } from '../modules/game/store'
import { awardCharacterXp, changeCreatureHealth, changeHealth as changeGameHealth, characterMisfits, giveItem, takeItem, joinCharacter, leaveCharacter, onEntityMoved, saveCharacter, triggerStoryMoment } from '../modules/game/characters'
import { saves } from './worlds/saves'
import { advanceWorldTime, longRest, performRest, shortRest, syncAlmanacs } from './worlds/time'
import {
  acceptBattleDefeat,
  claimBattleVictory,
  endBattle,
  endTurn,
  fleeBattle,
  joinBattle,
  parleyInBattle,
  retreatFromBattle,
  retryBattle,
  startBattle,
  wakeAtRestPoint
} from './worlds/battle'
import { buyFromShop, buybackFromShop, openShopState, restockShop, sellToShop, setShopDiscount } from './worlds/shops'
import { stepAiTurn } from './worlds/battleAi'
import { useAbilityInWorld, useItemInWorld } from './worlds/battleUse'
import './worlds/sheetTokens'
import { resolveTokens } from './worlds/tokenSources'
import { spawnCreature, updateCreature } from './worlds/creatures'
import { wakeMapSpawners } from './worlds/spawners'
import { blueprintSources, searchBlueprints, spawnBlueprint } from './worlds/blueprints'
import { saveInPlay } from './worlds/playLayer'
import { addPartyMember, adoptOldPlay, bring, copyWorldSave, createNewWorldSave, removePartyMember, removeSave, removeWorldSaves, setParty, takeOut, travel, travelParty } from './worlds/party'
import { decisions, storyActions } from '../modules/decisions/store'
import { factions } from './factions/store'
import { grantKnowledge, knowledge, worldsOfSheet } from './worlds/knowledge'
import { campaignHold, saveHold } from './library/holds'
import { cleanHold } from '@shared/characterHold'
import { splitKnowledgeRef } from '@shared/worldKnowledge'
import { mapObjectsStore } from './mapObjects/store'
import { triggerActionsStore } from './triggerActions/store'
import { runEffects } from './effects/run'
import { lootTablesStore } from './lootTables/store'
import { almanacs } from './almanac/store'
import { cleanSessionScene } from '@shared/almanac'
import { widgetInfo } from './data/widgetSources'
import { resolveThings } from '../modules/core/things'
import './data/glances'
import './data/htmlWidget'
import './data/characterStatsWidget'
import './cards/drawerWidget'
import './present/widget'
import './library/partWidget'
import { ifMissing, noteFailure, report, reportError, setProblemSink } from './util/report'
import { forgetMachineFacts, machineFacts } from './machineFacts'
import { BenchRunner } from './bench/run'
import { clearRuns, listRuns, removeRun } from './bench/store'
import { benchBest } from './bench/best'

let lastCpu: { idle: number; total: number } | null = null

function cpuPercent(): number | null {
  const now = os.cpus().reduce(
    (acc, c) => {
      const t = c.times
      acc.idle += t.idle
      acc.total += t.user + t.nice + t.sys + t.idle + t.irq
      return acc
    },
    { idle: 0, total: 0 }
  )
  const prev = lastCpu
  lastCpu = now
  if (!prev || now.total <= prev.total) return null
  return Math.round((1 - (now.idle - prev.idle) / (now.total - prev.total)) * 100)
}

const port = process.parentPort

function emit<K extends keyof Events>(event: K, payload: Events[K]): void {
  observeData(event, payload)
  port.postMessage({ event, payload })
}

setProblemSink((problem) => emit('engine.problem', problem))
process.on('unhandledRejection', (err) => reportError('error', 'engine', err))
process.on('uncaughtException', (err) => {
  reportError('error', 'engine', err, 'The engine hit an error it could not recover from and is restarting')
  setTimeout(() => process.exit(1), 100)
})

data.setEmitter(emit)
registerCoreAttributions()
creditsEvents.on('changed', () => emit('credits.changed', {}))
modules.on('changed', (list: ModuleInfo[]) => {
  const gone = syncModuleKinds(new Set(list.filter((m) => m.state === 'on' || m.state === 'loading').map((m) => m.id)), modules.pageTypesOff())
  for (const kind of gone) emit('kind.removed', { kind })
  emit('tools.changed', list)
})
registerWorkoutExport()
registerEntryExports()
void modules.start()
setToolsFolderCheck((abs) => modules.isProtected(abs))

const models = new ModelRegistry()
const host = new ModelHost((entry) => {
  const info = models.list().find((m) => m.id === entry.id)?.info ?? null
  const mmproj = models.projectorPath(entry.id)
  return { mtpLayers: models.mtpLayers(entry.id), mmproj, architecture: info?.architecture ?? null, template: models.templateText(entry.id), traits: modelTraitSet(info, mmproj !== null), build: serverBuild() }
})
const imageHost = new ImageHost(
  models,
  () => host.getState().modelId,
  () => host.suspendForVram()
)
imageHost.on('changed', (state) => emit('image.changed', state))
imageHistory.on('changed', (list) => emit('image.history.changed', list))
setImageRuntime({ host: imageHost, models })
const afterModelChange = <T>(id: string, result: T): T => {
  emit('packs.changed', {})
  if (host.loadedId === id) host.checkRestart(models.getConfig(id))
  return result
}
reportChildren((pids) => emit('engine.children', { pids }))
const packs = new Packs({ shippedDir: () => path.join(appFolder(), 'packs'), ownDir: () => path.join(machineRoot(), 'packs'), models, build: serverBuild, devices: serverDevices })
models.setOverlay((id, own) => packs.overlay(id, own))
void packs.reload().catch((err: unknown) => noteFailure(err, 'packs', 'Could not load the optimization packs'))
installEvents.on('changed', (helper: string) => emit('install.changed', { helper }))
const packsChanged = (): void => {
  emit('packs.changed', {})
  const id = host.loadedId
  if (id) host.checkRestart(models.getConfig(id))
}
installEvents.onHelper(LLAMA_SERVER, packsChanged)
installEvents.on('progress', (progress) => emit('install.progress', progress))
/** What the speed stats are read against: the model loaded right now, if any. */
function statsHost(): StatsSummary['host'] {
  const id = host.loadedId
  const entry = id ? models.list().find((x) => x.id === id) : undefined
  return {
    modelId: id,
    modelName: entry?.name ?? id,
    contextSize: id ? host.contextSize : null,
    gpuLayers: id ? host.gpuLayers : null,
    totalLayers: entry?.info?.layers ?? null
  }
}

const bench = new BenchRunner(
  emit,
  () => (host.loadedId ? (models.list().find((m) => m.id === host.loadedId) ?? null) : null),
  (id) => models.list().find((m) => m.id === id) ?? null
)

onActivated(LLAMA_SERVER, async () => {
  forgetMachineFacts()
  await host.restartOnActive()
  await minds.embedder.restartOnActive()
})
onActivated(SD_SERVER, () => imageHost.restartOnActive())
void endLeftovers()
  .then((n) => n && report('warning', 'server', `Ended ${n} model server${n > 1 ? 's' : ''} left running by an earlier run`))
  .catch((err: unknown) => noteFailure(err, 'server', 'Could not end model servers left by an earlier run'))
const agents = new AgentRegistry()
agents.useFolders(agentFolders)
const agentFolder = (): string | null => {
  const id = currentActor().agentId
  return id ? liveFolder(agents.list().find((a) => a.id === id)?.folder) : null
}
data.pages.setDefaultParent(agentFolder)
data.assets.setDefaultParent(agentFolder)
data.pages.setPlacer((type) => placeIn(kindOfPageType(type), agentFolder()))
data.assets.setPlacer((source) => placeFile(source.tool, agentFolder()))
const sessions = new SessionStore()
sessions.useIncognito((agentId) => agents.getOrDefault(agentId).incognito === true)
// Restore persisted pause state for all sessions
sessions.restorePaused()
// Initialize weaverCare paused state from persisted metadata
const requests = new UiRequests()
requests.on('changed', () => emit('ui.pending', requests.list()))
const permissions = new PermissionStore()
const checkpoints = new CheckpointStore((id) => sessions.files(id))
const runner = new ChatRunner(host, models, agents, sessions, requests, permissions, checkpoints, emit)
const modelRoutes = new ModelRoutes(host, models, { busy: () => runner.busy })
modelRoutes.on('ready', (info) => emit('engine.modelRoutes', info))
modelRoutes.start()
setGuideSource({
  guides: () => guideModules(),
  guide: (moduleId, agentId) => guideText(moduleId, agentId ? (agents.list().find((a) => a.id === agentId) ?? null) : null),
  agents: () => agents.list().map((a) => ({ id: a.id, name: a.name })),
  instructions: (agentId) => runner.agentInstructions(agentId)
})

setupCommands({ runner, sessions, agents })

setBindingResolver((agentId) => {
  if (!agentId) return null
  const agent = agents.getOrDefault(agentId)
  return characterBinding([...new Set([agent.sheet, ...(agent.sheets ?? [])].filter((s): s is string => !!s))])
})

const ROLE_CONFIG_KEY: Partial<Record<CompanionRole, keyof Pick<ImageModelConfig, 'vae' | 'tae' | 'clipL' | 'clipG' | 't5xxl' | 'llm' | 'llmVision'>>> = {
  vae: 'vae',
  tae: 'tae',
  clipL: 'clipL',
  clipG: 'clipG',
  t5xxl: 't5xxl',
  llm: 'llm',
  llmVision: 'llmVision'
}

models.on('changed', (list) => emit('models.changed', list))
downloads.on('changed', (list) => emit('downloads.changed', list))
downloads.on('completed', ({ item, files }: { item: DownloadItem; files: { target: string; role?: CompanionRole }[] }) => {
  void (async () => {
    const folders = [...new Set([...models.list().map((m) => m.folder).filter((f): f is string => Boolean(f)), item.folder])]
    models.scan(folders)
    // CRITICAL: fillInfo() MUST complete BEFORE auto-matching companions or checking model kinds,
    // otherwise newly downloaded diffusion checkpoints & companions have info=undefined and won't
    // show up in Image Generator or match VAE/CLIP/T5/LLM slots!
    await models.fillInfo()
    const list = models.allEntries()
    const byPath = new Map(list.filter((m) => !m.remote && m.path).map((m) => [path.resolve(m.path).toLowerCase(), m]))
    const primaryTarget = files.find((f) => f.role === 'model')?.target ?? item.path
    const mainEntry =
      (item.targetModelId ? list.find((m) => m.id === item.targetModelId) : undefined) ??
      (primaryTarget ? byPath.get(path.resolve(primaryTarget).toLowerCase()) : undefined)
    if (!mainEntry) return

    const ROLE_KIND: Partial<Record<CompanionRole, ModelKind>> = {
      vae: 'vae',
      tae: 'vae',
      clipL: 'text_encoder',
      clipG: 'text_encoder',
      t5xxl: 'text_encoder',
      llm: 'text_encoder',
      llmVision: 'projector',
      lora: 'lora'
    }
    for (const f of files) {
      const roleKind = f.role ? ROLE_KIND[f.role] : undefined
      if (!roleKind) continue
      const companionEntry = byPath.get(path.resolve(f.target).toLowerCase())
      if (companionEntry && companionEntry.info?.kind !== roleKind) {
        models.setKind(companionEntry.id, roleKind)
      }
    }

    if (item.expectedKind && item.expectedKind !== 'image') {
      if (mainEntry.info?.kind !== item.expectedKind) {
        models.setKind(mainEntry.id, item.expectedKind)
      }
      return
    }

    const hasCompanionRoles = files.some(
      (f) => f.role === 'vae' || f.role === 'tae' || f.role === 'clipL' || f.role === 'clipG' || f.role === 't5xxl' || f.role === 'llm'
    )
    const isPackOrImageDownload =
      item.expectedKind === 'image' ||
      Boolean(item.imageConfig) ||
      hasCompanionRoles ||
      mainEntry.info?.kind === 'image'

    if (!isPackOrImageDownload) return

    if (mainEntry.info?.kind !== 'image') {
      models.setKind(mainEntry.id, 'image')
    }

    const patch: Partial<ImageModelConfig> = { ...(item.imageConfig ?? {}) }
    for (const f of files) {
      const slotKey = f.role ? ROLE_CONFIG_KEY[f.role] : undefined
      if (!slotKey) continue
      const entry = byPath.get(path.resolve(f.target).toLowerCase())
      patch[slotKey] = entry?.id ?? f.target
    }
    if (Object.keys(patch).length > 0) models.setImageConfig(mainEntry.id, patch)
    const finalCfg = models.autoMatchImageCompanions(mainEntry.id)

    if (!models.getDefaultImageModel()) {
      models.setDefaultImageModel(mainEntry.id)
    }

    const refreshed = models.list().find((m) => m.id === mainEntry.id) ?? mainEntry
    const spec = resolveImageArchSpec(refreshed.info?.architecture, refreshed.name)
    const missingSlots =
      spec && finalCfg.mode !== 'model'
        ? missingRecipeSlots(spec, finalCfg).map((s) => s.label)
        : []

    emit('image.modelInstalled', {
      modelId: refreshed.id,
      modelName: refreshed.name,
      missingSlots
    })
  })().catch((err: unknown) => noteFailure(err, 'models', `Could not finish setting up downloaded files for ${item.name}`))
})
host.on('state', (state) => emit('model.state', state))
agents.on('changed', (list) => emit('agents.changed', list))
setAgentAccess(agents)
sessions.on('changed', (list) => emit('sessions.changed', list))

function refreshIdleInstructions(id: string): void {
  if (runner.isRunning(id) || runner.isCompacting(id) || !sessions.loadContext(id).instructions || sessions.messages(id).length) return
  try {
    runner.refreshInstructions(id)
  } catch (err) {
    noteFailure(err, 'chat', 'Could not refresh chat instructions')
  }
}
sessions.on('todos', (sessionId: string, list: TodoList) => emit('todos.changed', { sessionId, list }))
backdrops.on('changed', (sessionId: string, state: ChatBackdrops) => emit('backdrop.changed', { sessionId, state }))
backdrops.on('app', (backdrop: Backdrop | null) => emit('backdrop.app', { backdrop }))
setViewNotifier((id) => emit('module.view', { id }))
setBrowserOpener((url) => emit('browser.open', { url }))
setChatNudge((sessionId, text) => {
  const attempt = (n: number) => {
    if (!sessions.list().some((s) => s.id === sessionId)) return
    if (runner.isRunning(sessionId) || runner.isCompacting(sessionId)) {
      if (n < 60) setTimeout(() => attempt(n + 1), 2000)
      return
    }
    runner.send(sessionId, text).catch((err: unknown) => (n < 60 ? setTimeout(() => attempt(n + 1), 2000) : noteFailure(err, 'chat', 'Could not nudge the chat')))
  }
  attempt(0)
})
data.pages.setSingles(() => modules.singlePages())
data.pages.setOnRemove((id, up) => data.assets.reparent(id, up))
workout.onChange(() => emit('workout.changed', {}))
board.onChange(() => emit('board.changed', {}))
compendium.on('changed', () => emit('dnd.changed', {}))
gameDefs.on('changed', () => emit('game.changed', {}))
saves.on('changed', (world: string) => emit('saves.changed', { world }))
saves.on('changed', (world: string) => worldEvents.checkTriggers(world))
decisions.on('changed', () => emit('decisions.changed', {}))
storyActions.on('changed', () => emit('storyActions.changed', {}))
factions.on('changed', () => emit('factions.changed', {}))
storyboards.on('changed', () => emit('storyboards.changed', {}))
decrees.on('changed', () => emit('decrees.changed', {}))
npcs.on('changed', (world: string) => emit('npcs.changed', { world }))
knowledge.on('changed', (world: string) => emit('knowledge.changed', { world }))
worldEvents.on('changed', () => emit('worldEvents.changed', {}))
mapObjectsStore.on('changed', () => emit('mapObjects.changed', {}))
triggerActionsStore.on('changed', () => emit('triggerActions.changed', {}))
lootTablesStore.on('changed', () => emit('lootTables.changed', {}))
almanacs.onChange(() => emit('almanacs.changed', {}))
board.setNames((id) => agents.list().find((a) => a.id === id)?.name ?? 'an agent')
scripts.onChange(() => emit('python.changed', {}))
storyRuns.on('changed', () => emit('stories.changed', {}))
themes.on('changed', (list: Theme[]) => emit('themes.changed', list))
themes.on('deleted', (id: string) => {
  for (const a of agents.list()) if (a.theme === id) agents.save({ ...a, theme: null })
  emit('themes.deleted', { id })
})
avatars.on('changed', (list: Avatar[]) => emit('avatars.changed', list))
timeline.on('forgot', (kind: string, id: string) => emit('entry.removed', { kind, id }))
themes.on('ambience', (sessionId: string, ambience: Ambience) => emit('ambience.changed', { sessionId, ambience }))
themes.on('cue', (cue: AmbienceCue) => emit('ambience.cue', cue))
data.setToolCheck((id) => modules.isOn(id))
toolsets.on('changed', (list: Toolset[]) => emit('toolsets.changed', { list }))
worlds.on('changed', (id: string) => emit('worlds.changed', { id }))
maps.on('changed', (id: string) => emit('maps.changed', { id }))
watchJourneys()
panel.on('changed', (sessionId: string, items: PanelItem[]) => emit('panel.changed', { sessionId, items }))
setSessionAccess(sessions, (id) => {
  runner.abort(id)
  runner.forget(id)
  sessions.delete(id)
})
linkedFolders.on('changed', (list) => emit('folders.changed', list))
reminders.on('changed', (list) => emit('reminders.changed', list))
reminders.on('fired', (payload) => {
  timeline.record({ kind: 'reminder', entry: payload.id, action: 'fired', by: null, chat: payload.sessionId })
  emit('reminder.fired', payload)
})
timeline.on('changed', () => emit('timeline.changed', null))
routines.on('changed', (list) => emit('routines.changed', list))
reminders.on('failed', ({ id, message }: { id: string; message: string }) => report('error', 'reminders', `Scheduled task ${id} could not run: ${message}`))
reminders.start({
  run: async (r) => {
    let sessionId = r.sessionId && sessions.list().some((s) => s.id === r.sessionId) ? r.sessionId : null
    if (!sessionId) sessionId = sessions.create(agents.getOrDefault(r.agentId).id).id
    await runner.send(sessionId, `[Scheduled task] ${r.text}`)
  }
})
routines.start({
  agentExists: (id) => agents.list().some((a) => a.id === id),
  createChat: (agentId) => sessions.create(agentId).id,
  chatExists: (id) => sessions.list().some((s) => s.id === id),
  setupChat: (id, title, mode) => void sessions.update(id, { title, ...(mode ? { permissionMode: mode } : {}) }),
  send: (sessionId, text) => runner.send(sessionId, text),
  finished: (sessionId) =>
    new Promise((resolve) => {
      const done = (id: string, message: ChatMessage) => {
        if (id !== sessionId) return
        runner.off('finished', done)
        resolve(message)
      }
      runner.on('finished', done)
    }),
  describe: (e) => describeEvent(e),
  resolveEntry: (kind, link) => resolveRoutineEntry(kind, link),
  writePage: (page, heading, text) => {
    const body = `\n## ${heading}\n${text}\n`
    const found = data.pages.find(page, (p) => !p.type)
    if (found) data.pages.write({ ref: found.id, body, mode: 'append' })
    else data.pages.create({ title: toId(page) || page, body, parent: null })
  },
  notify: (sessionId, title, message) => emit('ui.notify', { sessionId, title, message })
})
const chatSearch = new ChatSearch(sessions, () => agents.list())
minds.setup({ modelPath: (id) => (models.has(id) ? models.get(id).path : null) })
minds.useRelationships((id) => agents.find(id)?.relationships ?? [])
agents.on('relationships', (agent: AgentProfile) => {
  void minds.syncRelationships(agent.id, agent.relationships ?? []).catch((err: unknown) => noteFailure(err, 'memory', `Could not index ${agent.name}'s relationships`))
})
minds.on('changed', (agentId) => emit('mind.changed', { agentId }))
minds.on('indexing', (progress) => emit('mind.indexing', progress))
styles.on('changed', (list) => emit('styles.changed', list))
customCommands.on('changed', (list) => emit('commands.changed', list))
tagStore.on('changed', () => emit('tags.changed', {}))
setupReasoner({ host, models, agents, sessions })
setupProbe({ sessions, agents })
player.setSender((command) => emit('player.command', command))

type Handlers = {
  [K in EngineRequestName]: (
    params: EngineRequests[K]['params']
  ) => EngineRequests[K]['result'] | Promise<EngineRequests[K]['result']>
}

function warmIndexes(): void {
  try {
    data.pages.list()
    data.assets.list()
  } catch (err) {
    noteFailure(err, 'engine', 'Could not warm the indexes')
    return
  }
}

const runStarterPacks = (): void => {
  void modules.ready().then(async () => {
    const res = await installStarterPacks()
    if (res.imported.length > 0) {
      const names = res.imported.slice(0, 6).join(', ')
      const more = res.imported.length > 6 ? ` (+${res.imported.length - 6} more)` : ''
      emit('ui.notify', {
        sessionId: '',
        title: `Imported ${res.imported.length} starter item${res.imported.length === 1 ? '' : 's'}`,
        message: `${names}${more}`
      })
    }
  })
}

vaultEvents.on('unlocked', () => {
  setTimeout(warmIndexes, 0)
  setTimeout(runStarterPacks, 50)
})
setTimeout(runStarterPacks, 100)

const handlers: Handlers = {
  ping: () => ({ pid: process.pid, at: Date.now() }),
  crash: () => {
    setTimeout(() => process.exit(1), 150)
    return true
  },
  'models.list': () => models.list(),
  'models.scan': ({ folders }) => models.scan(folders),
  'models.add': ({ path }) => models.add(path),
  'models.remove': async ({ id }) => {
    if (host.loadedId === id) await host.unload()
    return models.remove(id)
  },
  'models.state': () => host.getState(),
  'models.remote.save': (input) => models.saveRemote(input),
  'models.remote.test': ({ id }) => apiTest(models.remoteTarget(id)),
  'models.remote.probe': (input) => apiProbe(models.previewRemoteTarget(input)),
  'models.remote.models': (input) => listRemoteModels(models.previewRemoteTarget({ ...input, model: '', contextSize: null })),
  'models.load': async ({ id }) => {
    if (models.isRemote(id)) throw new Error('Remote models are not loaded here. Give an agent this model in Agents and it is used when that agent replies.')
    models.assertRunnable(id)
    if (models.infoFor(id)?.kind === 'image') throw new Error(`${models.get(id).name} is an image diffusion model. Use Generate image or an agent's image tool to run it on sd-server.`)
    if (sdServerLimits().autoSwapChatModel && (imageHost.getState().status !== 'unloaded' || imageHost.getState().pid)) {
      await imageHost.unload()
    }
    models.touch(id)
    return host.load(models.get(id), models.getConfig(id))
  },
  'models.fillInfo': () => models.fillInfo(),
  'hub.search': ({ query, family }) => searchHub(query, family),
  'hub.files': ({ repo, family }) => hubFiles(repo, family),
  'hub.fileInfo': ({ repo, file }) => hubFileInfo(repo, file),
  'hub.repoFacts': ({ repo, updatedAt }) => hubRepoFacts(repo, updatedAt),
  'hub.token.has': () => serviceKeys.has(HUB_TOKEN),
  'hub.token.set': ({ token }) => (serviceKeys.set(HUB_TOKEN, token?.trim() || null), serviceKeys.has(HUB_TOKEN)),
  'downloads.list': () => downloads.list(),
  'downloads.start': (input) => downloads.start(input),
  'downloads.pause': ({ id }) => downloads.pause(id),
  'downloads.resume': ({ id }) => downloads.resume(id),
  'downloads.cancel': ({ id }) => downloads.cancel(id),
  'downloads.clear': () => downloads.clearFinished(),
  'models.unload': () => host.unload(),
  'models.favourite': ({ id, on }) => models.setFavourite(id, on),
  'models.kind': ({ id, kind }) => models.setKind(id, kind),
  'machine.facts': ({ refresh }) => machineFacts(Boolean(refresh)),
  'bench.state': () => bench.state(),
  'bench.start': ({ modelId, axes }) => bench.start(modelId, axes),
  'bench.stop': () => bench.stop(),
  'bench.list': () => listRuns(),
  'bench.best': () => benchBest(summarize(statsHost()).models, PARAMS),
  'bench.remove': ({ id }) => (removeRun(id), listRuns()),
  'bench.clear': () => (clearRuns(), listRuns()),
  'system.stats': async () => {
    const vram = await host.vram()
    return {
      cpu: cpuPercent(),
      ramUsed: os.totalmem() - os.freemem(),
      ramTotal: os.totalmem(),
      engineRss: process.memoryUsage().rss,
      vramUsed: vram?.used ?? null,
      vramTotal: vram?.total ?? null
    }
  },
  'credits.list': () => listAttributions(modules.list()),
  'models.params': () => PARAMS,
  'models.config.get': ({ id }) => models.ownConfig(id),
  'packs.list': async ({ id }) => {
    await packs.reload()
    return packs.listing(id)
  },
  'packs.set': ({ id, on }) => {
    packs.setOn(id, on)
    emit('packs.changed', {})
    return afterModelChange(id, packs.listing(id))
  },
  'packs.import': async ({ file }) => {
    const title = await packs.importPack(file)
    packsChanged()
    return { title }
  },
  'packs.remove': async ({ file }) => {
    await packs.removePack(file)
    packsChanged()
  },
  'models.config.set': ({ id, patch }) => afterModelChange(id, models.setConfig(id, patch)),
  'models.config.reset': ({ id }) => afterModelChange(id, models.resetConfig(id)),
  'models.projector.get': ({ id }) => ({ ...models.projectorFor(id), options: models.projectors().map(({ id: pid, name }) => ({ id: pid, name })) }),
  'models.projector.set': ({ id, projector }) => afterModelChange(id, { ...models.setProjector(id, projector), options: models.projectors().map(({ id: pid, name }) => ({ id: pid, name })) }),
  'models.imageConfig.get': ({ id }) => models.getImageConfig(id),
  'models.imageConfig.set': ({ id, patch }) => models.setImageConfig(id, patch),
  'models.imageConfig.reset': ({ id }) => models.resetImageConfig(id),
  'models.imageConfig.autoMatch': ({ id }) => models.autoMatchImageCompanions(id),
  'models.imageCompanions': () => models.imageCompanions(),
  'models.loraTriggers.set': ({ id, triggers }) => models.setLoraTriggers(id, triggers),
  'models.defaultImage.get': () => models.getDefaultImageModel(),
  'models.defaultImage.set': ({ id }) => models.setDefaultImageModel(id),
  'image.status': () => imageHost.getState(),
  'image.load': ({ id }) => imageHost.load(id),
  'image.unload': () => imageHost.unload(),
  'image.generate': (req) => imageHost.generate(req),
  'image.edit': (req) => imageHost.edit(req),
  'image.cancel': () => imageHost.cancel(),
  'image.expandPrompt': async ({ mode, prompt, negativePrompt, loras, imageModel }) => {
    const cleanPrompt = prompt.trim()
    if (mode === 'prompt' && !cleanPrompt) throw new Error('Enter a short prompt idea first before expanding.')
    const loadedId = host.getState().modelId
    const remoteChat = models
      .list()
      .filter((m) => m.remote && m.remote.category !== 'image' && m.remote.hasKey)
      .sort((a, b) => Number(Boolean(b.favourite)) - Number(Boolean(a.favourite)) || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))[0]
    let target: (() => ReturnType<typeof host.serverTarget>) | ReturnType<typeof models.remoteTarget>
    if (loadedId && host.getState().status === 'ready') {
      target = () => host.serverTarget()
    } else if (remoteChat) {
      target = models.remoteTarget(remoteChat.id)
    } else {
      throw new Error('Load a chat model (or connect a remote chat model) in Models to expand image prompts.')
    }
    const system =
      mode === 'prompt'
        ? [
            'You expand short image-generation ideas into vivid, clear, high-signal image prompts.',
            'Output ONLY the final prompt text — no quotes, no preamble, no markdown, no explanation.',
            'Preserve every @kind:id link token and any LoRA trigger keywords verbatim.',
            'Describe subject, composition, lighting, atmosphere, materials, and style concisely in 1–3 sentences or comma-separated descriptors.'
          ].join(' ')
        : [
            'You write concise, effective negative prompts for image generation.',
            'Output ONLY a comma-separated negative prompt — no quotes, no preamble, no labels, no explanation.',
            'Focus on artifacts, anatomy defects, unwanted text/watermarks, and style mismatches relevant to the positive prompt.'
          ].join(' ')
    const lines = [
      cleanPrompt ? `Positive prompt: ${cleanPrompt}` : 'Positive prompt: (general high-quality image)',
      negativePrompt?.trim() ? `Current negative prompt: ${negativePrompt.trim()}` : '',
      loras?.length ? `Active LoRA trigger keywords to keep: ${loras.join(', ')}` : '',
      imageModel ? `Target image model: ${imageModel}` : '',
      mode === 'prompt' ? 'Expand the positive prompt.' : 'Write or refine the negative prompt.'
    ].filter(Boolean)
    const chat = new ApiChat(target, system)
    const raw = await chat.prompt(lines.join('\n'), { maxTokens: 320, temperature: 0.7, maxRounds: 1 })
    return raw
      .replace(/^```[\w-]*\s*|\s*```$/g, '')
      .replace(/^["']|["']$/g, '')
      .trim()
  },
  'image.history.list': () => imageHistory.list(),
  'image.history.remove': ({ id, deleteAsset }) => {
    const target = deleteAsset ? imageHistory.list().find((e) => e.id === id) : undefined
    const next = imageHistory.remove(id)
    if (deleteAsset && target?.assetId && data.assets.metaFor(target.assetId)) data.assets.delete(target.assetId)
    return next
  },
  'image.history.clear': () => imageHistory.clear(),
  'models.template.get': ({ id }) => models.getTemplate(id),
  'models.template.set': ({ id, choice }) => {
    if (choice.type === 'jinja' && !choice.template.trim()) throw new Error('The Jinja template is empty. Paste a chat template, or set Chat template back to the one in the file.')
    return afterModelChange(id, models.setTemplate(id, choice))
  },
  'agents.list': () => agents.list(),
  'agents.get': ({ id }) => agents.get(id),
  'agents.save': (draft) => agents.save(draft),
  'agents.presets': ({ role }) =>
    agentPresets(role).map((p) => ({
      id: p.id,
      moduleId: p.moduleId,
      role: p.role,
      name: p.name,
      description: p.description,
      installed: Boolean(agents.find(p.id))
    })),
  'agents.ensurePreset': ({ id }) => {
    const preset = agentPreset(id)
    if (!preset) throw notFound(new Error(`Unknown agent preset "${id}"`))
    return agents.ensurePreset(preset)
  },
  'agents.delete': ({ id, folder }) => {
    const gone = liveFolder(agents.get(id).folder)
    const removed = agents.delete(id)
    if (removed && gone && folder === 'delete') removeFolderTree(gone)
    return removed
  },
  'sessions.list': () => sessions.list(),
  'sessions.create': ({ agentId }) => sessions.create(agents.getOrDefault(agentId).id),
  'sessions.open': ({ id }) => ({
    meta: sessions.get(id),
    messages: runner.snapshot(id),
    running: runner.isRunning(id),
    usage: runner.usageFor(id),
    instructionsChanged: runner.instructionsChanged(id),
    summaries: runner.summaries(id),
    compacting: runner.isCompacting(id),
    todos: sessions.todos(id)
  }),
  'modules.pageView': ({ pageId, part }) => modules.pageView(pageId, part),
  'modules.pageAction': ({ pageId, name, payload }) => modules.pageAction(pageId, name, payload),
  'skills.list': () => skills.list(),
  'skills.read': ({ name }) => skills.read(name),
  'skills.write': ({ name, text }) => skills.write(name, text),
  'skills.delete': ({ name }) => skills.delete(name),
  'skills.template': () => skills.template(),
  'toolsets.list': () => toolsets.list(),
  'toolsets.save': (input) => toolsets.save(input),
  'toolsets.delete': ({ id }) => toolsets.delete(id),
  'worlds.list': () => worlds.list(),
  'worlds.create': ({ name, schema }) => worlds.create(name, schema ?? undefined),
  'worlds.rename': ({ id, name }) => worlds.rename(id, name),
  'worlds.setPlayer': ({ id, sheet }) => worlds.setPlayer(id, sheet),
  'worlds.addCharacter': ({ id, sheet, map }) => placeCharacter(id, sheet, map),
  'worlds.removeCharacter': ({ sheet }) => removeCharacter(sheet),
  'worlds.ofSheet': ({ sheet }) => worldOfSheet(sheet),
  'worlds.whereabouts': ({ sheet }) => whereabouts(sheet),
  'worlds.destinations': () => destinations(),
  'worlds.moveCharacter': ({ sheet, world, map, place }) => moveCharacter(sheet, world, map, place),
  'worldEvents.list': (args) => worldEvents.list(args?.worldId ?? null),
  'worldEvents.get': ({ id, worldId }) => worldEvents.get(id, worldId ?? null),
  'worldEvents.save': ({ event, previousId }) => worldEvents.save(event, previousId ?? null),
  'worldEvents.delete': ({ id, worldId }) => {
    worldEvents.remove(id, worldId ?? null)
    return true
  },
  'worldEvents.setStatus': ({ id, status, worldId }) => worldEvents.setStatus(id, status, worldId ?? null),
  'worldEvents.resolve': ({ id, worldId, outcomeId, transcriptSummary }) =>
    worldEvents.resolve(id, { worldId: worldId ?? null, outcomeId, transcriptSummary }),
  'conversions.pending': (args) => pendingConversions(args?.domain ?? null),
  'conversions.backup': ({ ids, target }) => backupConversions(ids, target),
  'conversions.run': ({ ids, choices }) => runConversions(ids, choices ?? {}),
  'worlds.setTags': ({ id, tags }) => worlds.setTags(id, tags),
  'worlds.setLaunch': ({ id, launch }) => worlds.setLaunch(id, launch),
  'worlds.setKnowledgeCues': ({ id, on }) => worlds.setKnowledgeCues(id, on),
  'actions.roll': ({ action, character, pick, world, deck }) => {
    const clean = cleanAction(action)
    const result = rollFor(clean, character, pick ?? null)
    journalAction(world ?? null, result)
    const save = world && clean.seconds ? saves.current(world) : null
    if (save && clean.seconds) advanceWorldTime(save.id, clean.seconds, 'action', Object.keys(save.characters))
    if (deck && hasSwap(result.cards)) swapCards(deck, result.cards)
    return result
  },
  'decisions.roll': ({ decision }) => rollDecision(cleanDecision(decision)),
  'decks.find': ({ ref, make }) => deckOf(ref, make === true),
  'decks.take': ({ ref, card }) => ({ deck: takeCard(ref, card) }),
  'decks.add': ({ ref, card, by }) => ({ deck: addCard(ref, card, by) }),
  'decks.swap': ({ ref, swap }) => ({ deck: swapCards(ref, cleanSwap(swap)) }),
  'decks.addSet': ({ ref, set }) => ({ deck: addSet(ref, set) }),
  'decks.setOwner': ({ deck, owner }) => setDeckOwner(deck, owner ? cleanDeckOwner(owner) : null),
  'worlds.journey': ({ id, sheet }) => worlds.journeys(id)[sheet] ?? [],
  'worlds.addJourney': ({ id, sheet, kind, text }) => {
    const entry = worlds.addJourney(id, sheet, kind, text)
    for (const alm of almanacs.list().filter((a) => a.worldId === id)) {
      try {
        almanacs.recordEntry(alm.id, {
          kind: 'travel',
          title: text.slice(0, 72) || 'Journey Event',
          summary: text,
          who: [actorLink(stripRef(sheet))]
        })
      } catch (err) {
        noteFailure(err, 'almanac', 'Could not mirror journey entry to Almanac')
      }
    }
    return entry
  },
  'places.visitors': ({ sheets }) => visitorsOf(sheets),
  'places.tokens': ({ world, tokens }) => resolveTokens(tokens, saveInPlay(world, false), world),
  'worlds.delete': ({ id }) => {
    removeWorldSaves(id)
    return worlds.delete(id)
  },
  'worlds.schema': ({ id }) => worlds.schema(id),
  'worlds.saveSchema': ({ id, schema }) => worlds.saveSchema(id, schema),
  'worlds.records': ({ id, type, layer }) => worlds.entities(id, type, true, layer ?? 'play'),
  'worlds.changes': ({ id, type, layer }) => worlds.changes(id, type, layer ?? 'play'),
  'maps.list': () => mapListing(),
  'maps.get': ({ id }) => maps.get(id),
  'maps.withPlace': ({ world, place }) => mapWithPlace(world, place),
  'places.here': ({ world }) => whoIsHere(world),
  'maps.create': ({ name }) => maps.create(name),
  'maps.save': ({ map }) => maps.save(map),
  'maps.import': ({ path: file, map }) => importMap(file, map),
  'maps.ensureDefaultTileset': () => ensureDefaultMapTileset(),
  'worlds.maps': ({ id }) => worlds.mapUses(id),
  'worlds.useMap': ({ id, map }) => worlds.useMap(id, map),
  'worlds.dropMap': ({ id, map }) => worlds.dropMap(id, map),
  'worlds.saveMapUse': ({ id, use }) => worlds.saveMapUse(id, use),
  'worlds.wakeSpawners': ({ world, map, entering }) => wakeMapSpawners(world, map, Boolean(entering)),
  'worlds.navigatePlace': (req) => navigatePlace(req),
  'objects.openContainer': (req) => openContainerState(req),
  'objects.unlock': (req) => unlockContainerState(req),
  'objects.transfer': (req) => transferContainerLoot(req),
  'objects.hitWithAbility': (req) => hitMapObjectWithAbility(req),
  'storyboards.list': ({ world }) => storyboards.list(world),
  'storyboards.get': ({ world, id }) => storyboards.get(world, id),
  'storyboards.save': ({ world, storyboard, previousId }) => storyboards.save(world, storyboard, previousId ?? null),
  'storyboards.createStarter': ({ world, title, starter }) => storyboards.createStarter(world, title, starter),
  'storyboards.delete': ({ world, id }) => storyboards.remove(world, id),
  'storyboards.markCompleted': ({ world, id }) => storyboards.markCompleted(world, id),
  'storyboards.rollCheck': (req) => rollStoryScrollCheck(req),
  'worlds.applyMutations': ({ world, mutations, actorSheet }) => applyWorldMutations(world, mutations, { actorSheet }),
  'decrees.list': ({ world, factionId }) => decrees.list(world, factionId ?? null),
  'decrees.save': ({ world, decree, previousId }) => decrees.save(world, decree, previousId ?? null),
  'decrees.delete': ({ world, id }) => decrees.remove(world, id),
  'decrees.enact': (req) => enactCouncilDecree(req),
  'commandTable.conveneSummit': (req) => conveneDiplomaticSummit(req),
  'maps.readers': () => mapReaders(),
  'worlds.put': ({ id, type, key, entity }) => (worlds.put(id, type, key, entity), true),
  'worlds.remove': ({ id, type, key }) => worlds.remove(id, type, key),
  'worlds.board': ({ id }) => worlds.board(id),
  'worlds.post': ({ id, author, to, message }) => worlds.post(id, author, to, message),
  'worlds.editPost': ({ id, index, message }) => worlds.editPost(id, index, message),
  'worlds.flags': ({ id }) => worlds.flags(id),
  'worlds.setFlag': ({ id, key, value }) => worlds.setFlag(id, key, value),
  'worlds.listTransferables': ({ world }) => listWorldTransferables(world),
  'worlds.copyItems': ({ entries, targetWorld, replace }) => copyWorldItems(entries, targetWorld, { replace }),
  'npcs.list': (args) => npcs.list(args?.world ?? null, args?.layer ?? 'play'),
  'npcs.get': ({ id, world, layer }) => npcs.get(id, world ?? null, layer ?? 'play'),
  'npcs.save': ({ world, npc, previousId }) => npcs.saveTemplate(world, npc, previousId ?? null),
  'npcs.delete': ({ world, id, saveOnly }) => {
    if (saveOnly) {
      npcs.removeInSave(world, id)
      return true
    }
    if (npcs.hasTemplate(world, id)) npcs.removeTemplate(world, id)
    else npcs.removeInSave(world, id)
    return true
  },
  'npcs.hasOverrides': ({ world, id }) => hasSaveNpcOverrides(world, id),
  'npcs.stamp': (req) => stampNpcs(req),
  'npcs.writeToTemplate': ({ world, id, asArchetype }) => writeNpcToTemplate(world, id, { asArchetype }),
  'npcs.resetInSave': ({ world, id }) => resetNpcInSave(world, id),
  'npcs.copyToSheet': ({ world, id, layer }) => copyNpcToSheet(world, id, layer ?? 'play'),
  'npcs.promoteToSheet': ({ world, id }) => promoteNpcToSheet(world, id),
  'npcs.copyFromSheet': (req) =>
    copySheetToNpc(req.world, req.sheet, {
      archetype: req.archetype,
      place: req.place,
      map: req.map,
      faction: req.faction,
      customTitle: req.customTitle
    }),
  'factions.list': (args) => factions.list(args?.world ?? null, args?.layer ?? 'template'),
  'factions.get': ({ id, world, layer }) => factions.get(id, world ?? null, layer ?? 'template'),
  'factions.save': ({ faction, world, previousId }) => factions.save(faction, world ?? null, previousId ?? null),
  'factions.delete': ({ id, world }) => {
    factions.remove(id, world ?? null)
    return true
  },
  'factions.seedStarters': ({ world }) => factions.seedStarters(world),
  'knowledge.list': ({ world }) => knowledge.list(world),
  'knowledge.get': ({ ref }) => {
    const parts = splitKnowledgeRef(ref)
    return parts && worlds.exists(parts.world) ? knowledge.find(parts.world, parts.id) : null
  },
  'knowledge.save': ({ world, entry, previousId }) => knowledge.save(world, entry, previousId ?? null),
  'knowledge.forSheet': ({ sheet }) => ({
    worlds: worldsOfSheet(sheet).map((id) => ({ id, name: worlds.meta(id).name, entries: knowledge.list(id) }))
  }),
  'knowledge.grant': ({ sheet, campaign, ref }) => grantKnowledge(sheet, campaign, ref),
  'holds.ofSheet': ({ sheet, campaign }) =>
    campaign
      ? [{ id: campaign, title: almanacs.get(campaign)?.title ?? campaign, hold: campaignHold(sheet, campaign) }]
      : almanacs.list().flatMap((a) => (a.holds?.[sheet] ? [{ id: a.id, title: a.title, hold: a.holds[sheet] }] : [])),
  'holds.save': ({ sheet, campaign, hold }) => {
    saveHold(sheet, campaign, cleanHold(hold))
    return true
  },
  'mapObjects.list': () => mapObjectsStore.list(),
  'mapObjects.get': ({ id }) => mapObjectsStore.get(id),
  'mapObjects.save': ({ object, previousId }) => mapObjectsStore.save(object, previousId ?? null),
  'mapObjects.delete': ({ id }) => { mapObjectsStore.remove(id); return true },
  'triggerActions.list': () => triggerActionsStore.list(),
  'triggerActions.get': ({ id }) => triggerActionsStore.get(id),
  'triggerActions.save': ({ action, previousId }) => triggerActionsStore.save(action, previousId ?? null),
  'triggerActions.delete': ({ id }) => { triggerActionsStore.remove(id); return true },
  'lootTables.list': () => lootTablesStore.list(),
  'lootTables.get': ({ id }) => lootTablesStore.find(id) ?? null,
  'lootTables.save': ({ table, previousId }) => lootTablesStore.save(table, previousId ?? null),
  'lootTables.delete': ({ id }) => { lootTablesStore.remove(id); return true },
  'lootTables.roll': ({ id }) => lootTablesStore.roll(id),
  'almanacs.list': () => almanacs.list(),
  'almanacs.get': ({ id }) => almanacs.find(id) ?? null,
  'almanacs.save': ({ almanac, previousId }) => almanacs.save(almanac, previousId ?? undefined),
  'almanacs.delete': ({ id }) => almanacs.remove(id),
  'almanacs.advanceClock': ({ id, deltaSeconds, absoluteTime }) => almanacs.advanceClock(id, deltaSeconds ?? 0, absoluteTime),
  'almanacs.recordEntry': ({ id, entry }) => almanacs.recordEntry(id, entry),
  'almanacs.archiveChat': (opts) => almanacs.archiveChat(opts),
  'sessions.setScene': ({ id, scene }) => {
    const cleaned = scene ? cleanSessionScene({ ...scene, worldId: sessions.get(id).scene?.worldId ?? null }) : null
    if (cleaned?.almanacId) {
      const alm = almanacs.find(cleaned.almanacId)
      if (alm && cleaned.characters.length) {
        const nextCast = [...new Set([...alm.cast, ...cleaned.characters])]
        if (nextCast.length !== alm.cast.length) almanacs.save({ ...alm, cast: nextCast }, alm.id)
      }
      if (cleaned.where && cleaned.characters.length) {
        for (const c of cleaned.characters) {
          const sheetId = stripRef(c).replace(/^sheet:/i, '').trim()
          if (!sheetId) continue
          try {
            const sh = getSheet(sheetId)
            if (sh.story.where !== cleaned.where) {
              saveSheet({ ...sh, story: { ...sh.story, where: cleaned.where } })
            }
          } catch {
            // Ad-hoc character name without a sheet
          }
        }
      }
    }
    const updated = sessions.update(id, { scene: cleaned })
    refreshIdleInstructions(id)
    return updated
  },
  'sessions.setDmMode': ({ id, on }) => {
    const updated = sessions.update(id, { dmMode: on })
    refreshIdleInstructions(id)
    return updated
  },
  'sessions.activeForWorld': ({ worldId, saveId }) => {
    const wantedWorld = String(worldId || '').trim()
    if (!wantedWorld) return null
    const wantedSave = saveId ? String(saveId).trim() : null
    const list = sessions.list()
    const match = (strictSave: boolean) =>
      list.find((s) => {
        const sc = s.scene
        if (!sc || sc.worldId !== wantedWorld) return false
        if ((sc.mode ?? 'gameplay') !== 'gameplay') return false
        if (strictSave && wantedSave) return sc.saveId === wantedSave
        return !wantedSave || !sc.saveId || sc.saveId === wantedSave
      }) ?? null
    return (wantedSave ? match(true) : null) ?? match(false)
  },
  'sessions.bindGameplay': ({ sessionId, agentId, worldId, saveId, mapId, placeKey, playerSheet, title }) => {
    const wantedWorld = String(worldId || '').trim()
    if (!wantedWorld) throw new Error('worldId is required to bind a Gameplay Chat')
    const chatAgent = agents.getOrDefault(sessionId ? sessions.get(sessionId).agentId : (agentId ?? ''))
    const outside = sheetsOutside(wantedWorld, [...new Set([...agentSheets(chatAgent), ...(playerSheet ? [String(playerSheet).trim()] : [])])])
    if (outside.length) throw new Error(`Not in ${worlds.meta(wantedWorld).name}: ${outside.map((o) => `${getSheet(o.sheet).title}${o.world ? ` (in ${worlds.meta(o.world).name})` : ''}`).join(', ')}. Put them in this world first.`)
    const created = !sessionId
    const meta = sessionId ? sessions.get(sessionId) : sessions.create(agents.getOrDefault(agentId ?? '').id)
    const wantedSave = saveId ? String(saveId).trim() : null
    const matchingAlmanac =
      almanacs.list().find((a) => a.worldId === wantedWorld && (!wantedSave || a.saveId === wantedSave)) ??
      almanacs.list().find((a) => a.worldId === wantedWorld) ??
      null
    const cleanPlace = placeKey ? String(placeKey).trim() : null
    const cleanPlayer = playerSheet ? String(playerSheet).trim() : null
    const where = cleanPlace
      ? cleanPlace.startsWith('@')
        ? cleanPlace
        : worldLink(wantedWorld, PLACE_TYPE_KEY, cleanPlace)
      : (matchingAlmanac?.opening?.startingWhere ?? '')
    const scene = cleanSessionScene({
      almanacId: matchingAlmanac?.id ?? '',
      mode: 'gameplay',
      worldId: wantedWorld,
      saveId: wantedSave ?? matchingAlmanac?.saveId ?? null,
      mapId: mapId ? String(mapId).trim() : null,
      placeKey: cleanPlace,
      playerSheet: cleanPlayer,
      where,
      characters: cleanPlayer ? [`@sheet:${cleanPlayer}`] : [],
      worldTime: matchingAlmanac?.currentTime ?? null
    })
    const nextTitle = created ? (title?.trim() || `${wantedWorld} · Gameplay`) : undefined
    const updated = sessions.update(meta.id, {
      ...(nextTitle ? { title: nextTitle } : {}),
      scene,
      dmMode: true
    })
    refreshIdleInstructions(meta.id)
    return updated
  },
  'sessions.detachGameplay': ({ id }) => {
    const updated = sessions.update(id, { scene: null, dmMode: false })
    refreshIdleInstructions(id)
    return updated
  },
  'sessions.rolloverGameplay': ({ id }) => {
    const prev = sessions.get(id)
    const scene = prev.scene
    if (!scene?.worldId || (scene.mode ?? 'gameplay') !== 'gameplay') {
      throw new Error('Only a bound Gameplay Chat can roll over to a fresh session.')
    }
    const worldId = scene.worldId
    const save = (scene.saveId ? saves.read(scene.saveId) : null) ?? saves.current(worldId)
    const playerSheet = scene.playerSheet ?? (worlds.exists(worldId) ? worlds.meta(worldId).player : null) ?? null
    let livePlaceKey = scene.placeKey ?? null
    if (playerSheet && worlds.exists(worldId)) {
      const presence = whoIsHere(worldId)
      for (const [pk, list] of Object.entries(presence)) {
        if (list.some((v) => v.sheet === playerSheet)) {
          livePlaceKey = pk
          break
        }
      }
    }
    const nextHandoff = (scene.handoffNumber ?? 1) + 1
    const baseTitle = prev.title.replace(/\s*\(#\d+\)\s*$/, '').trim() || `${worldId} · Gameplay`
    const next = sessions.create(prev.agentId)
    const nextScene = cleanSessionScene({
      ...scene,
      mode: 'gameplay',
      saveId: save?.id ?? scene.saveId ?? null,
      placeKey: livePlaceKey,
      where: livePlaceKey ? worldLink(worldId, PLACE_TYPE_KEY, livePlaceKey) : scene.where,
      worldTime: save?.clock?.time ?? scene.worldTime ?? null,
      parentSessionId: prev.id,
      handoffNumber: nextHandoff,
      archivedEntryId: null
    })
    const updated = sessions.update(next.id, {
      title: `${baseTitle} (#${nextHandoff})`,
      scene: nextScene,
      dmMode: true
    })

    // Zero-compaction carry-over: copy ONLY the verbatim last user message and last assistant reply
    const oldMessages = sessions.messages(prev.id)
    const lastAssistantIdx = [...oldMessages].reverse().findIndex((m) => m.role === 'assistant' && m.status === 'complete')
    const carry: typeof oldMessages = []
    if (lastAssistantIdx !== -1) {
      const aIdx = oldMessages.length - 1 - lastAssistantIdx
      for (let i = aIdx - 1; i >= 0; i--) {
        if (oldMessages[i].role === 'user') {
          carry.push(oldMessages[i])
          break
        }
      }
      carry.push(oldMessages[aIdx])
    } else {
      const lastUser = [...oldMessages].reverse().find((m) => m.role === 'user')
      if (lastUser) carry.push(lastUser)
    }

    if (carry.length) {
      const models = sessions.turnModels(prev.id)
      for (const msg of carry) {
        sessions.appendMessage(updated.id, msg)
        for (const [key, items] of models) if (sliceOwner(key) === msg.id) sessions.saveTurnModel(updated.id, key, items)
      }
    }

    // Detach outgoing session so activeForWorld points strictly to the fresh session (history stays intact)
    sessions.update(prev.id, { scene: null, dmMode: false })
    refreshIdleInstructions(updated.id)
    return updated
  },
  'sessions.world': ({ id }) => {
    const session = sessions.get(id)
    return chatWorld(session.scene, agents.getOrDefault(session.agentId))
  },
  'sessions.startMetaScene': ({ worldId, eventId, agentId }) => {
    const wantedWorld = String(worldId || '').trim()
    const wantedEvent = String(eventId || '').trim()
    const ev = worldEvents.get(wantedEvent, wantedWorld || null)
    const effectiveWorld = ev.worldId || wantedWorld
    const save = effectiveWorld ? saves.current(effectiveWorld) : null
    const meta = sessions.create(agents.getOrDefault(agentId ?? '').id)
    const leaders = [
      ...new Set(
        ev.participants
          .flatMap((p) => (p.kind === 'sheet' && p.refId ? [p.refId] : (p.characters ?? [])))
          .filter(Boolean)
      )
    ].map((s) => `@sheet:${s}`)
    const scene = cleanSessionScene({
      almanacId: '',
      mode: 'meta',
      worldId: effectiveWorld || null,
      saveId: save?.id ?? null,
      eventId: ev.id,
      where: '',
      characters: leaders,
      worldTime: save?.clock?.time ?? null
    })
    const updated = sessions.update(meta.id, {
      title: `Meta · ${ev.title}`,
      scene,
      dmMode: false
    })
    refreshIdleInstructions(updated.id)
    return updated
  },
  'stats.clear': () => clearStats(),
  'server.status': async () => ({ build: serverBuild(), logLines: llamaLimits().logLines, chat: await host.chatServer(), memory: memoryServer(), vram: await host.vram() }),
  'server.build': () => serverBuild(),
  'install.helpers': () => listHelpers(),
  'install.state': ({ helper }) => installState(helper),
  'install.check': async ({ helper }) => {
    await refreshReleases(helper)
    return installState(helper)
  },
  'install.choices': ({ helper, tag }) => choiceViews(helper, tag),
  'install.start': async ({ helper, tag, build, root }) => {
    await install(helper, { tag, build, root })
    return installState(helper)
  },
  'install.cancel': ({ helper }) => cancelJob(helper),
  'install.activate': async ({ helper, version, restart }) => {
    await activate(helper, version, restart)
    return installState(helper)
  },
  'install.verify': async ({ helper, version }) => {
    await verifyVersion(helper, version)
    return installState(helper)
  },
  'install.remove': ({ helper, version }) => {
    removeVersion(helper, version)
    return installState(helper)
  },
  'install.addExisting': async ({ helper, folder }) => {
    await addExisting(helper, folder)
    return installState(helper)
  },
  'install.settings': ({ helper, values }) => {
    changeInstall(helper, (r) => {
      r.settings = values
    })
    installEvents.changed(helper)
    return installState(helper)
  },
  'install.space': ({ folder }) => ({ free: freeSpace(folder) }),
  'server.stop': () => host.unload(),
  'server.restart': async () => {
    const id = host.loadedId
    if (!id) return host.getState()
    await host.unload()
    return host.load(models.get(id), models.getConfig(id))
  },
  'stats.summary': () => summarize(statsHost()),
  'backdrop.get': ({ sessionId }) => backdrops.get(sessionId),
  'themes.list': () => themes.list(),
  'themes.save': (input) => themes.save(input),
  'themes.delete': ({ id }) => (themes.delete(id), true),
  'avatars.list': () => avatars.list(),
  'avatars.save': (input) => avatars.save(input),
  'avatars.delete': ({ id }) => (avatars.delete(id), true),
  'ambience.get': ({ sessionId }) => themes.ambience(sessionId),
  'ambience.set': ({ sessionId, ambience, minutes }) => themes.setAmbience(sessionId, ambience, minutes),
  'backdrop.set': ({ sessionId, scope, backdrop, minutes }) => backdrops.set(sessionId, scope, backdrop, minutes),
  'panel.list': ({ sessionId }) => panel.list(sessionId),
  'panel.showEntry': ({ sessionId, entry, part }) => panel.show(sessionId, 'data', modules.panelTab('data'), { view: partView(entry, part), key: entry }),
  'panel.showWidget': ({ sessionId, dashboardId, widgetId }) => {
    const d = data.dashboards.get(dashboardId)
    const w = d.widgets.find((x) => x.id === widgetId)
    if (!w) throw new Error(`Widget "${widgetId}" not found`)
    return panel.show(sessionId, 'dashboards', modules.panelTab('data'), { view: boardView(d, w), key: `widget:${w.id}` })
  },
  'panel.remove': ({ sessionId, id }) => panel.remove(sessionId, (i) => i.id === id),
  'panel.clear': ({ sessionId, tab }) => panel.remove(sessionId, (i) => i.tab === tab),
  'weblog.list': () => readLines<WebLogEntry>(WEB_LOG).reverse().slice(0, 1000),
  'reminders.list': () => reminders.list(),
  'reminders.cancel': ({ id }) => reminders.cancel(id),
  'reminders.enable': ({ id, on }) => reminders.setEnabled(id, on),
  'reminders.snooze': ({ id, minutes }) => reminders.snooze(id, minutes),
  'folders.list': () => linkedFolders.list(),
  'folders.save': (folder) => linkedFolders.save(folder),
  'folders.delete': ({ id }) => linkedFolders.delete(id),
  'search.chats': ({ query }) => chatSearch.chats(query),
  'search.memory': ({ query }) => chatSearch.memory(query),
  'todos.set': ({ sessionId, items }) => sessions.setTodos(sessionId, items, true),
  'sessions.compact': ({ id }) => runner.compact(id),
  'player.report': (state) => player.report(state),
  'user.get': () => identity.get(),
  'user.set': (input) => identity.set(input),
  'places.get': () => places.get(),
  'places.set': ({ key, value }) => places.set(key, value),
  'commands.list': ({ sessionId, agentId }) => commandsFor({ sessionId, agentId: sessionId ? sessions.get(sessionId).agentId : agentId }).map(commandInfo),
  'commands.run': ({ sessionId, agentId, line }) => runCommand(line, { sessionId, agentId: sessionId ? sessions.get(sessionId).agentId : agentId }),
  'tools.list': () => modules.list(),
  'tools.enable': ({ id }) => modules.enable(id),
  'tools.disable': ({ id }) => modules.disable(id),
  'tools.reload': ({ id }) => modules.reload(id),
  'tools.settings': ({ id, values }) => modules.setSettings(id, values),
  'tools.setPermission': ({ id, tool, permission }) => modules.setToolPermission(id, tool, permission),
  'tools.setModulePermission': ({ id, permission }) => modules.setModulePermission(id, permission),
  'tools.customize': ({ id, patch }) => modules.customize(id, patch),
  'tools.guide': ({ id }) => moduleGuidePreview(id),
  'tools.create': (input) => modules.create(input),
  'tools.importMcp': ({ json }) => modules.importMcp(json),
  'tools.installZip': ({ path: file, replace }) => modules.installZip(file, replace),
  'tools.action': ({ id, name }) => modules.runAction(id, name),
  'tools.prefs.get': () => modules.getPrefs(),
  'tools.prefs.set': (patch) => modules.setPrefs(patch),
  'contextPrefs.get': () => contextPrefs.get(),
  'contextPrefs.set': (patch) => contextPrefs.set(patch),
  'sessions.refreshInstructions': ({ id }) => runner.refreshInstructions(id),
  'sessions.saveCache': ({ id }) => runner.saveCache(id),
  'sessions.warmCache': ({ id, save }) => runner.warmCache(id, save === true),
  'sessions.restoreCache': ({ id }) => runner.restoreCache(id),
  'sessions.cacheStatus': ({ id }) => runner.cacheStatus(id),
  'sessions.hydration': ({ id }) => runner.hydrationView(id),
  'cache.overview': () => runner.cacheOverview(),
  'cache.delete': ({ sessionId }) => runner.deleteCache(sessionId),
  'cache.clear': () => runner.clearAllCaches(),
  'cache.clearLive': () => runner.clearLiveCache(),
  'cache.cancelSave': ({ sessionId }) => runner.cancelSave(sessionId),
  'sessions.context': ({ id }) => ({ usage: runner.usageFor(id), instructionsChanged: runner.instructionsChanged(id) }),
  'agents.contextUsage': ({ agentId }) => runner.draftUsage(agentId),
  'sessions.prompt': ({ id, agentId }) => runner.promptView(id, agentId),
  'agents.promptCost': ({ draft }) => runner.promptCost(draft),
  'sessions.send': ({ id, text, attachments, elements }) => runner.send(id, text, attachments ?? [], undefined, cleanElements(elements)),
  'sessions.abort': ({ id }) => runner.abort(id),
  'sessions.rename': ({ id, title }) => sessions.update(id, { title: title.trim() || 'Untitled' }),
  'sessions.delete': ({ id }) => {
    runner.abort(id)
    runner.forget(id, true)
    return sessions.delete(id)
  },
  'ui.respond': ({ id, value }) => requests.respond(id, value),
  'ui.pending': () => requests.list(),
  'sessions.setMode': ({ id, mode }) => sessions.update(id, { permissionMode: mode }),
  'sessions.setStyle': ({ id, style }) => sessions.update(id, { reasoningStyle: style }),
  'sessions.setThinking': ({ id, thinking }) => sessions.update(id, { thinking }),
  'sessions.setToolChoice': ({ id, toolChoice }) => sessions.update(id, { toolChoice }),
  'sessions.editResult': ({ id, messageId, partId, text }) => runner.editResult(id, messageId, partId, text),
  'sessions.editReply': ({ id, messageId, edits }) => runner.editReply(id, messageId, edits),
  'sessions.rewindPreview': ({ id, messageId }) => runner.rewindPreview(id, messageId),
  'sessions.rewind': ({ id, messageId }) => runner.rewind(id, messageId),
  'sessions.regenerate': ({ id, messageId }) => runner.regenerate(id, messageId),
  'sessions.pickVersion': ({ id, messageId, version }) => runner.pickVersion(id, messageId, version),
  'sessions.fork': ({ id, messageId }) => runner.fork(id, messageId),
  'permissions.get': () => permissions.get(),
  'permissions.set': (rules) => permissions.set(rules),
  'permissions.defaults': () => DEFAULT_RULES,
  'shell.info': () => detectShell(),
  'models.facts': () => host.facts(),
  'board.list': () => board.list(),
  'dnd.list': ({ kind }) => compendium.all(kind).map(({ text: _text, ...ref }) => ref),
  'dnd.get': ({ kind, id }) => {
    const entry = compendium.get(kind, id)
    return { entry, srd: compendium.isSrd(kind, id), own: compendium.own(kind).some((e) => e.id === id) }
  },
  'dnd.save': ({ kind, entry, previousId }) => compendium.save(kind, entry, previousId),
  'dnd.remove': ({ kind, id }) => compendium.remove(kind, id),
  'game.list': ({ type }) => gameDefs.list(type),
  'game.get': ({ type, id }) => gameDefs.get(type, id),
  'game.save': ({ type, def, previousId }) => gameDefs.save(type, def, previousId),
  'game.remove': ({ type, id }) => gameDefs.remove(type, id),
  'game.catalog': () => gameDefs.catalog(),
  'game.joinCharacter': ({ sheet, template }) => joinCharacter(sheet, template),
  'game.saveCharacter': ({ sheet, record }) => saveCharacter(sheet, record),
  'game.leaveCharacter': ({ sheet }) => leaveCharacter(sheet),
  'saves.advance': ({ id, seconds, source, sheets }) => advanceWorldTime(id, seconds, source, sheets),
  'saves.shortRest': ({ id, sheets, hitDice }) => shortRest(id, sheets, hitDice),
  'saves.longRest': ({ id, sheets }) => longRest(id, sheets),
  'saves.rest': ({ id, ...opts }) => performRest(id, opts),
  'saves.list': ({ world }) => saves.worldSaves(world),
  'saves.all': () => saves.list(),
  'saves.get': ({ id }) => saves.get(id),
  'saves.current': ({ world }) => saves.current(world),
  'saves.create': ({ world, name, copy, options }) => (copy ? copyWorldSave(world, name) : createNewWorldSave(world, name, options)),
  'saves.select': ({ world, id }) => saves.select(world, id),
  'saves.rename': ({ id, name }) => saves.rename(id, name),
  'saves.remove': ({ id }) => removeSave(id),
  'saves.bring': ({ id, sheet }) => bring(id, sheet),
  'saves.takeOut': ({ sheet }) => takeOut(sheet),
  'saves.setParty': ({ id, members }) => setParty(id, members),
  'saves.addPartyMember': ({ id, sheet, place, map }) => addPartyMember(id, sheet, place, map),
  'saves.removePartyMember': ({ id, sheet }) => removePartyMember(id, sheet),
  'saves.travelParty': ({ id, map, place }) => travelParty(id, map, place),
  'saves.adopt': ({ world }) => adoptOldPlay(world),
  'saves.travel': ({ sheet, id, map, place }) => travel(sheet, id, map, place),
  'saves.spawnCreature': ({ world, map, creature, faction, at }) => spawnCreature(world, map, creature, faction, at),
  'saves.updateCreature': ({ world, creature, faction }) => updateCreature(world, creature, faction),
  'saves.spawnBlueprint': ({ world, map, source, id, name, faction, at }) => spawnBlueprint(world, map, source, id, name, faction, at),
  'blueprints.sources': () => blueprintSources(),
  'blueprints.search': ({ source, query, limit }) => searchBlueprints(source, query, limit),
  'game.misfits': ({ sheet }) => characterMisfits(sheet),
  'game.giveItem': ({ sheet, item, count, gold }) => giveItem(sheet, item, count, gold),
  'game.takeItem': ({ sheet, item, count }) => takeItem(sheet, item, count),
  'game.changeHealth': ({ sheet, delta }) => changeGameHealth(sheet, delta),
  'game.changeCreatureHealth': ({ world, uid, delta }) => changeCreatureHealth(world, uid, delta),
  'effects.run': (req) => runEffects(req),
  'game.useAbility': ({ sheet, ability, target, targets, world, at, distance }) => useAbilityInWorld(sheet, ability, target, world, at, distance, targets),
  'game.useItem': ({ sheet, item, target, world, at }) => useItemInWorld(sheet, item, target, world, at),
  'battle.start': ({ world, map, initiatorId, targetIds }) => startBattle({ world, map, initiatorId, targetIds }),
  'battle.join': ({ world, entries }) => joinBattle(world, entries),
  'battle.endTurn': ({ world }) => endTurn(world),
  'battle.parley': (req) => parleyInBattle(req),
  'battle.flee': ({ world }) => fleeBattle(world),
  'battle.end': ({ world }) => endBattle(world),
  'battle.claimVictory': ({ world }) => claimBattleVictory(world),
  'battle.retry': ({ world }) => retryBattle(world),
  'battle.wakeAtRestPoint': ({ world }) => wakeAtRestPoint(world),
  'battle.retreat': ({ world }) => retreatFromBattle(world),
  'battle.acceptDefeat': ({ world }) => acceptBattleDefeat(world),
  'battle.stepAi': ({ world, allowParty }) => stepAiTurn(world, { allowParty }),
  'shops.open': (req) => openShopState(req),
  'shops.restock': (req) => restockShop(req),
  'shops.setDiscount': (req) => setShopDiscount(req),
  'shops.buy': (req) => buyFromShop(req),
  'shops.sell': (req) => sellToShop(req),
  'shops.buyback': (req) => buybackFromShop(req),
  'game.awardXp': ({ sheet, amount, classId, reason }) => awardCharacterXp(sheet, { amount, classId, reason }),
  'game.onMove': (req) => onEntityMoved(req),
  'game.storyTrigger': ({ sheet, tag, summary, detail, flags }) => triggerStoryMoment(sheet, { tag, summary, detail, flags }),
  'saves.markUsed': ({ id, trigger, flag }) => saves.markUsed(id, trigger, flag),
  'saves.setFlag': ({ id, flag }) => saves.setFlag(id, flag),
  'saves.writeClock': ({ id, clockId, clock }) => {
    const saved = saves.writeClock(id, clockId, clock)
    syncAlmanacs(saved)
    return saved
  },
  'decisions.get': ({ id }) => decisions.get(id),
  'decisions.save': ({ decision, previousId }) => decisions.save(decision, previousId),
  'storyActions.get': ({ id }) => storyActions.get(id),
  'storyActions.list': () => storyActions.list(),
  'decisions.list': () => decisions.list(),
  'storyActions.save': ({ action, previousId }) => storyActions.save(action, previousId),
  'dnd.import': ({ kind, json, apply }) => {
    let raw: unknown
    try {
      raw = JSON.parse(json)
    } catch {
      throw new Error('That is not valid JSON.')
    }
    return compendium.import(kind, raw, apply)
  },
  'board.add': ({ text }) => board.add(null, text),
  'board.update': ({ id, text }) => board.update(id, text),
  'board.remove': ({ id }) => (board.remove(id), true),
  'workout.overview': () => workout.overview(),
  'workout.history': () => workout.history(),
  'workout.log': ({ workout: w, date, sets }) => workout.record(w, date, sets),
  'workout.deleteSession': ({ date, workout: w }) => (workout.deleteSession(w, date), true),
  'export.describe': ({ source, args, options }) => describeExport(source, args, options),
  'export.build': (choice) => buildExport(choice),
  'workout.setLog': ({ date, exercise, workout: w, values }) => (workout.setLog(date, exercise, w, values), true),
  'workout.deleteDay': ({ date }) => (workout.deleteDay(date), true),
  'workout.patchExercise': ({ id, unit, muscles }) => (workout.patchExercise(id, { unit, muscles }), true),
  'workout.logExercise': ({ date, exercise, workout: w, values }) => workout.logExercise(date, exercise, values, w),
  'workout.save': ({ type, id, title, data: value }) => workout.save(type, { id, title, data: value }),
  'workout.saveWorkouts': ({ json }) => workout.saveWorkouts(json),
  'workout.workoutsFormat': () => WORKOUTS_FORMAT,
  'workout.saveExercises': ({ json }) => workout.saveExercises(json),
  'workout.exercisesFormat': () => EXERCISES_FORMAT,
  'python.scripts': () => scripts.list(),
  'stories.list': () => storyRuns.summaries(),
  'stories.act': ({ id, action, note }) => storyRuns.act(id, action, note),
  'stories.delete': ({ id }) => (storyRuns.delete(id), true),
  'python.save': ({ id, name, code, description }) => scripts.save({ id, name, code, description }),
  'python.delete': ({ id }) => (scripts.delete(id), true),
  'python.run': async ({ id }) => (await scripts.run(id)).script,
  'library.find': ({ query, kind, limit }) => libraryFind(query, kind, limit ?? 2000, USER),
  'library.reindex': () => {
    clearIndexes()
    warmIndexes()
    return true
  },
  'library.overview': ({ query, perKind, kind, kinds, skip }) => libraryOverview(query, perKind, USER, kinds ?? (kind ? [kind] : null), skip ?? []),
  'timeline.recent': ({ limit }) => timelineRows(Math.min(50, Math.max(1, limit)), USER),
  'routines.list': () => routines.list(),
  'routines.save': (draft) => routines.save(draft),
  'routines.enable': ({ id, on }) => routines.setEnabled(id, on),
  'routines.run': ({ id }) => (routines.runNow(id), true),
  'library.kinds': () => allKinds(),
  'library.kindInfo': () => kindInfo(),
  'library.guides': () => specialPages(USER),
  'library.clearKind': ({ kind }) => clearKind(kind),
  'library.rename': ({ entry, name }) => renameEntry(entry, name),
  'library.duplicate': ({ entry }) => duplicateEntry(entry),
  'library.rollText': ({ text }) => rollText(text),
  'slideshows.save': ({ id, title, data: value }) => (id ? saveSlideshow(id, value) : createSlideshow(title, value)),
  'carry.save': (input) => carrySave(input),
  'carry.describe': ({ entry }) => carryDescribe(entry),
  'carry.peek': ({ sources }) => carryPeek(sources),
  'carry.open': ({ source, mode }) => carryOpen(source, mode),
  'portability.describeKind': ({ kind }) => portabilityDescribeKind(kind),
  'portability.estimate': (input) => portabilityEstimate(input),
  'portability.markdown': (input) => portabilityMarkdown(input),
  'portability.export': (input) => portabilityExport(input),
  'portability.peek': (input) => portabilityPeek(input),
  'portability.import': (input) => portabilityImport(input),
  'sheets.list': () => sheetIds().map((s) => getSheet(s.id)),
  'sheets.get': ({ id }) => getSheet(id),
  'repos.list': () => allRepos(),
  'repos.get': ({ id }) => getRepo(id),
  'repos.save': (input) => saveRepo(input),
  'sheets.save': (input) => saveSheet(input),
  'sheets.setFaction': ({ id, faction }) => setSheetFaction(id, faction),
  'sheets.setImage': ({ id, image }) => setSheetImage(id, image),
  'relations.backs': ({ owner, refs }) => relationBacks(owner, refs),
  'relations.put': ({ holder, entry }) => putRelation(holder, entry),
  'library.remove': ({ entry }) => (removeEntry(entry), true),
  'tags.set': ({ entry, tags }) => {
    const { kind, id } = resolveEntry(entry, null, USER)
    return tagStore.set(kind.kind, id, tags)
  },
  'tags.of': ({ entry }) => {
    const { kind, id } = resolveEntry(entry, null, USER)
    return tagStore.of(kind.kind, id)
  },
  'tags.list': ({ kind }) => tagStore.counts(kind ?? undefined),
  'tags.map': () => tagStore.map(),
  'library.has': ({ kind, id }) => entryExists(kind, id),
  'library.resolve': ({ entry }) => {
    const { kind, id } = resolveEntry(entry, null, USER)
    return { kind: kind.kind, id }
  },
  'library.exportFolder': (input) => exportToFolder(input),
  'library.preview': ({ entry }) => previewEntry(entry, USER),
  'library.drawable': () => drawableEntries(USER),
  'library.draw': ({ entry, count }) => drawEntry(entry, Math.max(1, Math.round(count)), USER),
  'library.read': ({ entry }) => {
    const { kind, id } = resolveEntry(entry, null, USER)
    return resolveIncludes(kind.full(id, {}, USER))
  },
  'library.fields': ({ entry }) => entryFields(entry),
  'library.inside': ({ entry }) => entryInside(entry),
  'library.field': ({ entry, field }) => entryField(entry, field),
  'data.pages.list': () => data.pages.list(),
  'saveFolders.list': () => placeRows(),
  'saveFolders.answer': ({ target, type }) => placeAnswer(target ?? kindOfPageType(type ?? null)),
  'saveFolders.set': ({ target, place }) => saveFolders.set(target, place),
  'data.pages.get': ({ id }) => data.pages.get(id),
  'data.pages.find': ({ id }) => ifMissing(() => data.pages.get(id), null),
  'data.pages.create': ({ title, body, fields, type, parent, folder, tags }) => {
    const page =
      folder === undefined
        ? data.pages.create({ title, body, fields, type, parent: parent ?? null })
        : data.pages.create({ title, body, fields, type, parent: folder ? data.pages.makeFolders(folder) : null, fixedParent: true })
    if (tags?.length) tagStore.set(kindOfPageType(type), page.id, tags)
    return page
  },
  'data.pages.write': ({ id, title, body }) => data.pages.write({ ref: id, title, body }),
  'data.pages.append': ({ ref, text }) => data.pages.write({ ref, title: ref, body: text, mode: 'append' }),
  'data.pages.view': ({ id, view }) => data.pages.setView(id, view),
  'data.pages.image': ({ id, image }) => data.pages.setImage(id, image),
  'data.pages.voice': ({ id, voice }) => data.pages.setVoice(id, voice),
  'tts.piperVoices': ({ folder }) => piperVoices(folder),
  'tts.piper': ({ exe, folder, voice, text, rate }) => piperSpeak(exe, folder, voice, text, rate),
  'data.pages.fields': ({ id, changes }) => data.pages.editFields(id, changes),
  'data.pages.delete': ({ id }) => (data.pages.metaFor(id)?.type === 'folder' ? data.deleteFolder(id) : data.pages.delete(id)),
  'data.pages.move': ({ id, parent }) => data.pages.move(id, parent),
  'data.pages.search': ({ query }) => data.pages.search(query),
  'data.pages.backlinks': ({ id }) => data.pages.backlinks(id),
  'data.records.add': ({ pageId, values, at }) => data.pages.addRecords(pageId, [values], {}, at)[0],
  'data.records.update': ({ pageId, recordId, values }) => data.pages.updateRecords(pageId, [{ id: recordId, values }])[0],
  'data.records.move': ({ pageId, recordId, to }) => (data.pages.moveRecord(pageId, recordId, to), true),
  'data.records.delete': ({ pageId, recordIds }) => data.pages.deleteRecords(pageId, recordIds),
  'data.assets.list': () => data.assets.list(),
  'data.assets.get': ({ id }) => data.assets.get(id),
  'data.assets.find': ({ id }) => (data.assets.exists(id) ? data.assets.get(id) : null),
  'data.assets.import': ({ paths: files, parent }) => {
    const folder = data.pages.folderOf(parent ?? null)
    return files.map((f) => {
      const added = data.assets.register(f, { tool: null, sessionId: null, original: f })
      return folder ? data.assets.move(added.id, folder) : added
    })
  },
  'data.import': ({ paths: files, parent }) => importToLibrary(files, parent),
  'data.pages.makeFolders': ({ path: folder }) => data.pages.makeFolders(folder),
  'data.assets.delete': ({ id }) => data.assets.delete(id),
  'data.assets.move': ({ id, parent }) => data.assets.move(id, data.pages.folderOf(parent)),
  'data.assets.path': ({ id }) => data.assets.filePath(data.assets.get(id)),
  'dashboards.list': () => data.dashboards.list(),
  'dashboards.home': () => data.dashboards.home(),
  'dashboards.create': ({ name, icon, onToolbar }) => data.dashboards.create({ name, icon, onToolbar }),
  'dashboards.update': ({ id, ...patch }) => data.dashboards.update(id, patch),
  'dashboards.delete': ({ id }) => data.dashboards.delete(id),
  'dashboards.reorder': ({ ids }) => data.dashboards.reorder(ids),
  'widgets.add': ({ dashboardId, title, source, view, options }) => data.dashboards.addWidget(dashboardId, { title, source, view, options }).dashboard,
  'widgets.create': ({ dashboardId, kind }) => data.dashboards.createWidget(dashboardId, kind),
  'widgets.info': () => widgetInfo(),
  'widgets.update': ({ dashboardId, widgetId, ...patch }) => data.dashboards.updateWidget(dashboardId, widgetId, patch).dashboard,
  'widgets.remove': ({ dashboardId, widgetId }) => data.dashboards.removeWidget(dashboardId, widgetId),
  'widgets.place': ({ dashboardId, things, at }) => data.placeSources(dashboardId, resolveThings(things, true, USER).sources, at),
  'data.assets.importBytes': ({ name, base64 }) => data.assets.registerBytes(path.basename(name).replace(/[^\w.\- ]/g, '_') || 'pasted.png', Buffer.from(base64, 'base64'), { tool: null, sessionId: null, original: null }),
  'data.assets.setNetwork': ({ id, on }) => data.assets.setNetwork(id, on),
  'data.assets.describe': ({ id, description, areas }) => data.assets.describe(id, description, areas),
  'widgets.layout': ({ dashboardId, layouts }) => data.dashboards.setLayouts(dashboardId, layouts),
  'vault.status': () => vaultStatus(),
  'vault.setKey': ({ key }) => {
    if (!key) runner.lock()
    setPrivateKey(key ? Buffer.from(key, 'base64') : null)
    sessions.reload()
    if (key) requests.resolveKind('unlock', true)
    const status = vaultStatus()
    emit('vault.changed', status)
    return status
  },
  'vault.migrate': () => migrate(),
  'data.check': () => checkFiles(),
  'mind.overview': ({ agentId }) => minds.overview(agentId),
  'mind.memories': ({ agentId }) => minds.memories(agentId),
  'mind.remember': ({ agentId, id, text, pinned }) => minds.remember(agentId, { id, text, pinned, by: 'user', sessionId: null }),
  'mind.forget': ({ agentId, id }) => (minds.forget(agentId, id, null), true),
  'mind.thoughts': ({ agentId, month }) => minds.thoughts(agentId, month),
  'mind.forgetThought': ({ agentId, id }) => minds.forgetThought(agentId, id),
  'mind.forgetJournal': ({ agentId, id }) => minds.forgetJournal(agentId, id),
  'mind.journal': ({ agentId, month }) => minds.journal(agentId, month),
  'mind.search': ({ agentId, query, limit }) => minds.search(agentId, query, limit ?? 20),
  'mind.prefs.get': () => ({ ...minds.getPrefs(), loaded: minds.embedder.loaded, error: minds.embedder.error }),
  'mind.prefs.set': (patch) => {
    minds.setPrefs(patch)
    return { ...minds.getPrefs(), loaded: minds.embedder.loaded, error: minds.embedder.error }
  },
  'styles.list': () => styles.list(),
  'commands.custom.list': () => customCommands.list(),
  'commands.custom.save': (input) => customCommands.save(input),
  'commands.custom.delete': ({ id }) => customCommands.delete(id),
  'styles.save': (input) => styles.save(input),
  'styles.delete': ({ id }) => styles.delete(id),
  'dev.simulateTools': ({ sessionId, prompt, calls }) => {
    if (process.env.SEVEN_DEV_TOOLS !== '1') throw new Error('dev.simulateTools is only available with SEVEN_DEV_TOOLS=1')
    return runner.simulate(sessionId, prompt, calls)
  },
  'care.pause': ({ sessionId }) => {
    emit('care.pause', { sessionId })
    return true
  },
  'care.resume': ({ sessionId }) => {
    emit('care.resume', { sessionId })
    return true
  },
  'care.output': ({ sessionId, text }) => {
    emit('care.output', { sessionId, text })
    return true
  },
  'safety.goalUpdates.get': ({ sessionId }) => {
    // Return empty structure if no data exists
    return { goals: [], stances: [], arcs: [] }
  }
}

port.on('message', async ({ data }) => {
  const { id, name, params } = data as EngineWireRequest
  const handler = handlers[name] as ((p: unknown) => unknown) | undefined
  if (!handler) {
    port.postMessage({ id, ok: false, error: `Unknown request: ${name}` })
    return
  }
  try {
    await modules.ready()
    const result = await handler(params)
    port.postMessage({ id, ok: true, result })
  } catch (err) {
    port.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err), code: errorCode(err) ?? undefined })
  }
})

const shutdown = async (): Promise<void> => {
  runner.closeActive()
  try {
    timeline.flush()
  } catch (err) {
    reportError('warning', 'timeline', err, 'Could not save the timeline on exit')
  }
  await modules.dispose().catch((err: unknown) => noteFailure(err, 'engine', 'Could not shut the modules down'))
  await modelRoutes.close().catch((err: unknown) => noteFailure(err, 'engine', 'Could not close the model routes'))
  await host.dispose().catch((err: unknown) => noteFailure(err, 'engine', 'Could not stop the model server'))
  await imageHost.unload().catch((err: unknown) => noteFailure(err, 'engine', 'Could not stop the image server'))
  await minds.embedder.unload().catch((err: unknown) => noteFailure(err, 'engine', 'Could not stop the embedding server'))
  process.exit(0)
}

process.on('SIGTERM', () => void shutdown())
