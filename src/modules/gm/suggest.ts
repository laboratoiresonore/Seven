/**
 * Deterministic `suggest_next` engine for the Seven `gm` module.
 *
 * Ranks open narrative threads with zero LLM calls and deterministic tie-breaking:
 * 1. Unresolved story map nodes (dead ends, active scenes, open branches, orphans)
 * 2. Unfired foreshadow clues & active/solvable mysteries (via `src/modules/foreshadow`)
 * 3. Stalled emotional/story arcs (via `src/modules/arcs`)
 */

import type { ToolContext } from '../../engine/tools/types'
import { buildMapReport, type StoryMapState, type StoryNode } from './graph'
import {
  readArcSnapshot,
  readForeshadowSnapshot,
  type ArcSnapshot,
  type ExternalReaders,
  type ForeshadowSnapshot
} from './integrations'

export type SuggestionSource = 'story_map' | 'foreshadow' | 'arcs' | 'fallback'

export type SuggestionKind =
  | 'dead_end_node'
  | 'active_node'
  | 'open_node'
  | 'unreachable_node'
  | 'unfired_clue'
  | 'solvable_mystery'
  | 'active_mystery'
  | 'stalled_arc'
  | 'seed_story'

export interface NextSuggestion {
  id: string
  source: SuggestionSource
  kind: SuggestionKind
  priority: number
  targetId?: string
  label: string
  action: string
  reason: string
}

export interface SuggestNextOptions {
  limit?: number
  nowMs?: number
  stallWindow?: number
  staleAfterMs?: number
  readers?: ExternalReaders
  ctx?: ToolContext
}

export interface SuggestNextResult {
  totalCandidates: number
  suggestions: NextSuggestion[]
  sourcesChecked: {
    storyMap: boolean
    foreshadow: boolean
    arcs: boolean
  }
}

const SOURCE_ORDER: Record<SuggestionSource, number> = {
  story_map: 0,
  foreshadow: 1,
  arcs: 2,
  fallback: 3
}

const DEFAULT_STALL_WINDOW = 3
const DEFAULT_STALE_MS = 30 * 60 * 1000 // 30 minutes
const FLAT_TENSION_EPSILON = 0.05

function nodeSuggestions(map: StoryMapState): NextSuggestion[] {
  if (map.nodes.length === 0) return []
  const report = buildMapReport(map)
  const deadEndSet = new Set(report.deadEndIds)
  const unreachableSet = new Set(report.unreachableIds)
  const suggestions: NextSuggestion[] = []

  for (const node of map.nodes) {
    if (node.status !== 'open' && node.status !== 'active') continue
    suggestions.push(scoreNode(node, deadEndSet.has(node.id), unreachableSet.has(node.id)))
  }

  return suggestions
}

function scoreNode(node: StoryNode, isDeadEnd: boolean, isUnreachable: boolean): NextSuggestion {
  const tensionBoost = node.tension !== undefined ? Math.round(node.tension * 10) : 0

  if (isDeadEnd) {
    const base = node.status === 'active' ? 88 : 80
    return {
      id: `node:dead_end:${node.id}`,
      source: 'story_map',
      kind: 'dead_end_node',
      priority: Math.min(100, base + tensionBoost),
      targetId: node.id,
      label: node.label,
      action: `Branch or resolve dead-end ${node.kind} "${node.label}" (${node.id}) using link_nodes or resolve_node.`,
      reason: `Node "${node.id}" is ${node.status} with no outgoing links.`
    }
  }

  if (isUnreachable) {
    return {
      id: `node:unreachable:${node.id}`,
      source: 'story_map',
      kind: 'unreachable_node',
      priority: 72,
      targetId: node.id,
      label: node.label,
      action: `Connect orphan node "${node.label}" (${node.id}) to the main story map with link_nodes.`,
      reason: `Node "${node.id}" cannot be reached from the map root.`
    }
  }

  if (node.status === 'active') {
    return {
      id: `node:active:${node.id}`,
      source: 'story_map',
      kind: 'active_node',
      priority: Math.min(95, 76 + tensionBoost),
      targetId: node.id,
      label: node.label,
      action: `Advance active ${node.kind} "${node.label}" (${node.id}) toward a linked branch or resolution.`,
      reason: `Node "${node.id}" is currently active.`
    }
  }

  return {
    id: `node:open:${node.id}`,
    source: 'story_map',
    kind: 'open_node',
    priority: Math.min(90, 62 + tensionBoost),
    targetId: node.id,
    label: node.label,
    action: `Bring open ${node.kind} "${node.label}" (${node.id}) into play.`,
    reason: `Node "${node.id}" remains open on the story map.`
  }
}

function foreshadowSuggestions(snapshot: ForeshadowSnapshot): NextSuggestion[] {
  if (!snapshot.available || snapshot.clues.length === 0) return []
  const out: NextSuggestion[] = []

  for (const clue of snapshot.clues) {
    if (clue.kind === 'mystery') {
      if (clue.canBeSolved) {
        out.push({
          id: `mystery:solve:${clue.id}`,
          source: 'foreshadow',
          kind: 'solvable_mystery',
          priority: 92,
          targetId: clue.id,
          label: clue.label,
          action: `Stage a reveal scene for mystery "${clue.label}" (${clue.id}) — enough clues have been gathered.`,
          reason: `Mystery "${clue.id}" has ${clue.cluesFound ?? 0}/${clue.cluesNeeded ?? 1} clues and is ready to solve.`
        })
      } else {
        out.push({
          id: `mystery:clue:${clue.id}`,
          source: 'foreshadow',
          kind: 'active_mystery',
          priority: 70,
          targetId: clue.id,
          label: clue.label,
          action: `Surface another clue toward active mystery "${clue.label}" (${clue.id}).`,
          reason: `Mystery "${clue.id}" has ${clue.cluesFound ?? 0}/${clue.cluesNeeded ?? 1} clues found.`
        })
      }
      continue
    }

    const typePriority =
      clue.foreshadowType === 'chekhov'
        ? 86
        : clue.foreshadowType === 'prophecy'
          ? 84
          : clue.foreshadowType === 'clue'
            ? 78
            : clue.foreshadowType === 'callback'
              ? 74
              : 68

    out.push({
      id: `foreshadow:${clue.id}`,
      source: 'foreshadow',
      kind: 'unfired_clue',
      priority: typePriority,
      targetId: clue.id,
      label: clue.label,
      action: `Pay off or echo planted ${clue.foreshadowType ?? 'clue'} "${clue.label}" (${clue.id}).`,
      reason: `Foreshadowing element "${clue.id}" (${clue.foreshadowType ?? 'clue'}) is still planted and unfired.`
    })
  }

  return out
}

export interface StalledArcFinding {
  reasonCode: 'no_beats' | 'flat_tension' | 'stale_beat' | 'unresolved_climax'
  priority: number
  action: string
  reason: string
}

/**
 * Deterministically inspect an ArcSnapshot for stall conditions.
 */
export function detectStalledArc(
  arc: ArcSnapshot,
  opts: { nowMs?: number; stallWindow?: number; staleAfterMs?: number } = {}
): StalledArcFinding[] {
  if (!arc.available || arc.phaseKey === 'resolution') return []

  const stallWindow = Math.max(2, opts.stallWindow ?? DEFAULT_STALL_WINDOW)
  const staleAfterMs = Math.max(1000, opts.staleAfterMs ?? DEFAULT_STALE_MS)
  const findings: StalledArcFinding[] = []

  // 1. Unresolved climax with repeated beats
  if ((arc.phaseKey === 'climax' || arc.tension >= 0.8) && arc.beatsCount >= 2) {
    findings.push({
      reasonCode: 'unresolved_climax',
      priority: 85,
      action: `Resolve the peak conflict in ${arc.phase} and transition the arc toward falling action.`,
      reason: `Arc has stayed at high tension (${Math.round(arc.tension * 100)}%) in ${arc.phase} across ${arc.beatsCount} beats.`
    })
  }

  // 2. Flat tension plateau across the recent beat window
  if (arc.beats.length >= stallWindow) {
    const recent = arc.beats.slice(-stallWindow)
    const tensions = recent.map((b) => b.tension).filter((t): t is number => typeof t === 'number')
    if (tensions.length >= stallWindow) {
      const span = Math.max(...tensions) - Math.min(...tensions)
      if (span <= FLAT_TENSION_EPSILON) {
        findings.push({
          reasonCode: 'flat_tension',
          priority: 82,
          action: `Introduce a complication or emotional shift to break the flat tension plateau in ${arc.phase}.`,
          reason: `Last ${stallWindow} beats in ${arc.phase} stayed within ${Math.round(span * 100)}% tension range.`
        })
      }
    }
  }

  // 3. Stale latest beat timestamp (when nowMs is available and beat has valid ISO timestamp)
  if (arc.beats.length > 0 && opts.nowMs !== undefined) {
    const latest = arc.beats[arc.beats.length - 1]
    const ts = Date.parse(latest.timestamp)
    if (Number.isFinite(ts) && opts.nowMs - ts >= staleAfterMs) {
      const minutes = Math.round((opts.nowMs - ts) / 60000)
      findings.push({
        reasonCode: 'stale_beat',
        priority: 75,
        action: `Record a fresh story beat to resume momentum in ${arc.phase}.`,
        reason: `No new arc beat recorded in ${minutes} minute(s) while in ${arc.phase}.`
      })
    }
  }

  // 4. Zero-beat stall in a non-resolution phase
  if (arc.beatsCount === 0 && arc.beats.length === 0) {
    findings.push({
      reasonCode: 'no_beats',
      priority: 58,
      action: `Establish an opening beat to move the arc forward from ${arc.phase}.`,
      reason: `Arc is in ${arc.phase} (${Math.round(arc.progressPercent)}%) with 0 recorded beats.`
    })
  }

  return findings
}

function arcSuggestions(
  arc: ArcSnapshot,
  opts: { nowMs?: number; stallWindow?: number; staleAfterMs?: number }
): NextSuggestion[] {
  return detectStalledArc(arc, opts).map((f) => ({
    id: `arc:${f.reasonCode}:${arc.phaseKey}`,
    source: 'arcs',
    kind: 'stalled_arc',
    priority: f.priority,
    targetId: arc.phaseKey,
    label: `${arc.phase} (${f.reasonCode})`,
    action: f.action,
    reason: f.reason
  }))
}

/**
 * Deterministic comparator: priority DESC, source order ASC, id ASC.
 */
function compareSuggestions(a: NextSuggestion, b: NextSuggestion): number {
  if (b.priority !== a.priority) return b.priority - a.priority
  const sourceDiff = SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source]
  if (sourceDiff !== 0) return sourceDiff
  return a.id.localeCompare(b.id)
}

/**
 * Compute deterministic next-beat suggestions from the story map, foreshadow module,
 * and arcs module.
 */
export async function suggestNext(
  map: StoryMapState,
  options: SuggestNextOptions = {}
): Promise<SuggestNextResult> {
  const limit = Math.max(1, Math.min(20, Math.floor(options.limit ?? 5)))
  const readForeshadow = options.readers?.readForeshadow ?? readForeshadowSnapshot
  const readArcs = options.readers?.readArcs ?? readArcSnapshot

  const [foreshadow, arcs] = await Promise.all([
    readForeshadow(options.ctx),
    readArcs(options.ctx)
  ])

  const candidates: NextSuggestion[] = [
    ...nodeSuggestions(map),
    ...foreshadowSuggestions(foreshadow),
    ...arcSuggestions(arcs, {
      nowMs: options.nowMs,
      stallWindow: options.stallWindow,
      staleAfterMs: options.staleAfterMs
    })
  ]

  candidates.sort(compareSuggestions)

  if (candidates.length === 0) {
    const fallback: NextSuggestion = {
      id: 'fallback:seed_story',
      source: 'fallback',
      kind: 'seed_story',
      priority: 10,
      label: 'Start a story thread',
      action: 'Add an opening node with add_node or roll a quick NPC with npc_quick to seed the next scene.',
      reason: 'No unresolved story-map nodes, unfired foreshadow clues, or stalled arcs were found.'
    }
    return {
      totalCandidates: 1,
      suggestions: [fallback],
      sourcesChecked: {
        storyMap: true,
        foreshadow: foreshadow.available,
        arcs: arcs.available
      }
    }
  }

  return {
    totalCandidates: candidates.length,
    suggestions: candidates.slice(0, limit),
    sourcesChecked: {
      storyMap: true,
      foreshadow: foreshadow.available,
      arcs: arcs.available
    }
  }
}
