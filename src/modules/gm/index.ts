/**
 * Seven `gm` module — Game Master toolkit & branching story map.
 *
 * Tools:
 * - add_node: add or update a node in the branching story map (sanitized labels/ids/scores only)
 * - link_nodes: connect two story map nodes (cycle-safe, optional reject_cycle)
 * - resolve_node: update a node's status (open/active/resolved/abandoned)
 * - map_report: cycle-safe graph analysis (reachability, dead ends, branch points, cycles, Mermaid)
 * - suggest_next: deterministic suggestions from unresolved nodes, unfired foreshadow clues, and stalled arcs
 * - npc_quick: deterministic seeded NPC generator using Seven's random utilities (no LLM)
 *
 * Weaver Care: every tool blocks immediately via `ToolBlocked` while `isPaused(ctx.sessionId)` is true,
 * makes zero network calls, and never persists raw user text.
 */

import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolContext, ToolDef } from '../../engine/tools/types'
import { isPaused } from '../../engine/safety/weaverCare'
import {
  NODE_KINDS,
  NODE_STATUSES,
  addNode,
  buildMapReport,
  cleanStoryMap,
  createEmptyMap,
  linkNodes,
  resolveNode,
  type NodeKind,
  type NodeStatus,
  type StoryMapState
} from './graph'
import { NPC_GENRES, NPC_ROLES, formatNpcMarkdown, generateQuickNpc, type NpcGenre } from './npc'
import { suggestNext } from './suggest'

export * from './graph'
export * from './npc'
export * from './integrations'
export * from './suggest'

const STORAGE_KEY = 'story_map'

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    private loadMap(): StoryMapState {
      return cleanStoryMap(this.storage.get<unknown>(STORAGE_KEY, createEmptyMap()))
    }

    private saveMap(map: StoryMapState): void {
      this.storage.set(STORAGE_KEY, map)
    }

    private assertNotPaused(ctx: ToolContext): void {
      if (isPaused(ctx.sessionId)) {
        throw new sdk.ToolBlocked(
          'GM tools are paused while Weaver Care is active for this session.',
          'weaver_care_paused'
        )
      }
    }

    define(tools: { add(tool: ToolDef): void }): void {
      const add = (
        name: string,
        description: string,
        properties: Record<string, unknown>,
        required: string[],
        run: (params: Record<string, unknown>, ctx: ToolContext) => Promise<string> | string
      ) =>
        tools.add({
          name,
          group: 'gm',
          needsWorkspace: false,
          description,
          params: {
            type: 'object',
            properties,
            ...(required.length ? { required } : {})
          } as ToolDef['params'],
          execute: async (params, ctx) => {
            this.assertNotPaused(ctx)
            try {
              return await run(params, ctx)
            } catch (err) {
              if (err instanceof sdk.ToolError) throw err
              throw new sdk.ToolError(err instanceof Error ? err.message : String(err))
            }
          }
        })

      add(
        'add_node',
        'Add a node (scene, decision, checkpoint, milestone, encounter, or ending) to the branching story map. Stores only short labels, ids, tags, and scores (no raw user text).',
        {
          id: { type: 'string', description: 'Optional stable slug id (auto-generated from label if omitted)' },
          label: { type: 'string', description: 'Short label for this story node (max 64 chars)' },
          kind: { type: 'string', enum: [...NODE_KINDS], description: 'Node type (default: scene)' },
          status: { type: 'string', enum: [...NODE_STATUSES], description: 'Node status (default: open)' },
          tension: { type: 'number', minimum: 0, maximum: 1, description: 'Optional tension score from 0 to 1' },
          tags: { type: 'array', items: { type: 'string' }, description: 'Optional short tag labels' },
          is_root: { type: 'boolean', description: 'Set this node as the story map root' },
          update: { type: 'boolean', description: 'If true and id already exists, update the node in place' }
        },
        ['label'],
        (p) => {
          const current = this.loadMap()
          const result = addNode(current, {
            id: sdk.params.optStr(p, 'id') ?? undefined,
            label: sdk.params.str(p, 'label'),
            kind: (sdk.params.optStr(p, 'kind') as NodeKind | null) ?? undefined,
            status: (sdk.params.optStr(p, 'status') as NodeStatus | null) ?? undefined,
            tension: typeof p.tension === 'number' ? p.tension : undefined,
            tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === 'string') : undefined,
            isRoot: sdk.params.optBool(p, 'is_root') ?? false,
            update: sdk.params.optBool(p, 'update') ?? false
          })
          this.saveMap(result.map)
          return JSON.stringify(
            {
              created: result.created,
              rootId: result.map.rootId,
              node: result.node,
              nodeCount: result.map.nodes.length
            },
            null,
            2
          )
        }
      )

      add(
        'link_nodes',
        'Create a directed branch link from one story map node to another. Cycle-safe: reports whether the link forms a cycle and can reject cycles when reject_cycle is true.',
        {
          from: { type: 'string', description: 'Source node id' },
          to: { type: 'string', description: 'Target node id' },
          label: { type: 'string', description: 'Short branch or choice label (default: "leads to")' },
          weight: { type: 'number', description: 'Optional numeric weight/priority score' },
          reject_cycle: { type: 'boolean', description: 'If true, refuse to add a link that creates a cycle' }
        },
        ['from', 'to'],
        (p) => {
          const current = this.loadMap()
          const result = linkNodes(current, {
            from: sdk.params.str(p, 'from'),
            to: sdk.params.str(p, 'to'),
            label: sdk.params.optStr(p, 'label') ?? undefined,
            weight: typeof p.weight === 'number' ? p.weight : undefined,
            rejectCycle: sdk.params.optBool(p, 'reject_cycle') ?? false
          })
          this.saveMap(result.map)
          return JSON.stringify(
            {
              edge: result.edge,
              createsCycle: result.createsCycle,
              cyclePath: result.cyclePath,
              edgeCount: result.map.edges.length
            },
            null,
            2
          )
        }
      )

      add(
        'resolve_node',
        'Update a story map node status (resolved, active, open, or abandoned) without changing its links.',
        {
          id: { type: 'string', description: 'Node id to update' },
          status: { type: 'string', enum: [...NODE_STATUSES], description: 'New status (default: resolved)' }
        },
        ['id'],
        (p) => {
          const current = this.loadMap()
          const status = (sdk.params.optStr(p, 'status') as NodeStatus | null) ?? 'resolved'
          const result = resolveNode(current, sdk.params.str(p, 'id'), status)
          this.saveMap(result.map)
          return JSON.stringify({ node: result.node }, null, 2)
        }
      )

      add(
        'map_report',
        'Generate a cycle-safe structural report of the branching story map (counts, reachability, unresolved nodes, dead ends, branch points, cycles, and Mermaid flowchart).',
        {
          start_id: { type: 'string', description: 'Optional node id to analyze reachability from (defaults to map root)' }
        },
        [],
        (p) => {
          const current = this.loadMap()
          const report = buildMapReport(current, sdk.params.optStr(p, 'start_id') ?? undefined)
          return JSON.stringify(report, null, 2)
        }
      )

      add(
        'suggest_next',
        'Return deterministic next-beat suggestions ranked from unresolved story map nodes, unfired foreshadow clues/mysteries, and stalled arcs. No LLM calls.',
        {
          limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum suggestions to return (default: 5)' },
          stall_window: { type: 'integer', minimum: 2, maximum: 20, description: 'Recent arc beat window used to detect flat-tension stalls (default: 3)' }
        },
        [],
        async (p, ctx) => {
          const current = this.loadMap()
          const result = await suggestNext(current, {
            limit: sdk.params.optInt(p, 'limit') ?? 5,
            stallWindow: sdk.params.optInt(p, 'stall_window') ?? 3,
            nowMs: Date.now(),
            ctx
          })
          return JSON.stringify(result, null, 2)
        }
      )

      add(
        'npc_quick',
        'Deterministically generate a quick NPC (name, archetype, disposition, traits, quirk, motivation, secret, hook, and optional stat block) from a seed with zero LLM calls.',
        {
          seed: { type: 'string', description: 'Optional seed string for reproducible generation; omit to draw a fresh replayable seed' },
          role: { type: 'string', description: `Optional role (e.g. ${NPC_ROLES.join(', ')})` },
          genre: { type: 'string', enum: [...NPC_GENRES], description: 'Setting genre (default: fantasy)' },
          include_stats: { type: 'boolean', description: 'Include RPG stat block (default: true)' },
          format: { type: 'string', enum: ['json', 'markdown'], description: 'Output format (default: json)' }
        },
        [],
        (p) => {
          const npc = generateQuickNpc({
            seed: p.seed !== undefined && p.seed !== null ? String(p.seed) : undefined,
            role: sdk.params.optStr(p, 'role') ?? undefined,
            genre: (sdk.params.optStr(p, 'genre') as NpcGenre | null) ?? undefined,
            includeStats: sdk.params.optBool(p, 'include_stats') ?? true
          })
          if (sdk.params.optStr(p, 'format') === 'markdown') {
            return formatNpcMarkdown(npc)
          }
          return JSON.stringify(npc, null, 2)
        }
      )
    }
  }

export default factory
