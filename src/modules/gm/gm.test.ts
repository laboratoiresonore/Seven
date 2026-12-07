import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { parseManifest } from '../../engine/modules/manifest'
import { sdk, type ModuleTool } from '../../engine/modules/sdk'
import { CarePause, guardTurn, isPaused, resume } from '../../engine/safety/weaverCare'
import { ToolBlocked, type ToolContext, type ToolOutput } from '../../engine/tools/types'
import gmFactory, {
  addNode,
  buildMapReport,
  cleanStoryMap,
  createEmptyMap,
  detectCycles,
  formatNpcMarkdown,
  generateQuickNpc,
  linkNodes,
  readArcSnapshot,
  readForeshadowSnapshot,
  resolveNode,
  sanitizeLabel,
  suggestNext,
  type ArcSnapshot,
  type ForeshadowSnapshot
} from './index'

function makeTestContext(sessionId: string): ToolContext {
  return {
    sessionId,
    workspace: null,
    folders: [],
    groups: ['gm'],
    signal: new AbortController().signal,
    ui: {
      ask: async () => null,
      notify: () => undefined
    },
    permissions: {} as ToolContext['permissions'],
    checkpoints: { save: () => undefined },
    output: () => undefined,
    budget: null,
    agentId: null,
    react: () => undefined,
    panel: {} as ToolContext['panel']
  }
}

function outputText(res: string | ToolOutput): string {
  return typeof res === 'string' ? res : res.text
}

describe('GM Module', () => {
  describe('Story Map Graph (add_node, link_nodes, map_report)', () => {
    it('adds nodes, assigns default root, rejects duplicate ids unless update=true', () => {
      let map = createEmptyMap()
      const first = addNode(map, { id: 'gate', label: 'The Iron Gate', kind: 'scene', status: 'active', tension: 0.3 })
      map = first.map
      assert.strictEqual(first.created, true)
      assert.strictEqual(map.rootId, 'gate')
      assert.strictEqual(first.node.id, 'gate')

      assert.throws(() => addNode(map, { id: 'gate', label: 'Duplicate Gate' }), /already exists/)

      const updated = addNode(map, {
        id: 'gate',
        label: 'The Sundered Gate',
        status: 'resolved',
        tension: 0.7,
        update: true
      })
      assert.strictEqual(updated.created, false)
      assert.strictEqual(updated.node.label, 'The Sundered Gate')
      assert.strictEqual(updated.node.status, 'resolved')
      assert.strictEqual(updated.node.tension, 0.7)
    })

    it('sanitizes labels and ids to avoid storing raw multi-line user prose', () => {
      const longRaw = 'Line one "quoted" <script>\nLine two with extra\twhitespace ' + 'x'.repeat(200)
      const label = sanitizeLabel(longRaw)
      assert(!label.includes('\n'), 'must collapse newlines')
      assert(!label.includes('"') && !label.includes('<') && !label.includes('>'), 'must strip unsafe chars')
      assert(label.length <= 64, `label length ${label.length} must be <= 64`)

      const { node } = addNode(createEmptyMap(), { label: longRaw, tags: ['Main Quest!!', '  Act 1 '] })
      assert(node.label.length <= 64)
      assert.deepStrictEqual(node.tags, ['main-quest', 'act-1'])
    })

    it('links branching nodes and computes reachability, branch points, dead ends, and endings', () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'start', label: 'Tavern Arrival', kind: 'scene', status: 'resolved' }).map
      map = addNode(map, { id: 'alley', label: 'Dark Alley', kind: 'encounter', status: 'open' }).map
      map = addNode(map, { id: 'guild', label: 'Guild Hall', kind: 'decision', status: 'active' }).map
      map = addNode(map, { id: 'vault', label: 'Vault Finale', kind: 'ending', status: 'open' }).map
      map = addNode(map, { id: 'orphan', label: 'Forgotten Shrine', kind: 'scene', status: 'open' }).map

      map = linkNodes(map, { from: 'start', to: 'alley', label: 'Slip outside' }).map
      map = linkNodes(map, { from: 'start', to: 'guild', label: 'Meet the broker' }).map
      map = linkNodes(map, { from: 'guild', to: 'vault', label: 'Take the contract' }).map

      const report = buildMapReport(map)
      assert.strictEqual(report.rootId, 'start')
      assert.strictEqual(report.nodeCount, 5)
      assert.strictEqual(report.edgeCount, 3)
      assert.strictEqual(report.hasCycles, false)
      assert.strictEqual(report.maxDepth, 2)
      assert.deepStrictEqual(report.reachableIds, ['start', 'alley', 'guild', 'vault'])
      assert.deepStrictEqual(report.unreachableIds, ['orphan'])
      assert.deepStrictEqual(report.branchPoints, [{ id: 'start', label: 'Tavern Arrival', outDegree: 2 }])
      assert.deepStrictEqual(report.deadEndIds, ['alley', 'orphan'])
      assert.deepStrictEqual(report.endingIds, ['vault'])
      assert(report.mermaid.includes('flowchart LR'))
      assert(report.mermaid.includes('start -->|"Slip outside"| alley'))
    })

    it('is cycle-safe on self-loops and multi-node cycles and supports rejectCycle mode', () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'hub', label: 'Market Hub', status: 'active' }).map
      map = addNode(map, { id: 'docks', label: 'Foggy Docks', status: 'open' }).map
      map = addNode(map, { id: 'sewers', label: 'Old Sewers', status: 'open' }).map

      map = linkNodes(map, { from: 'hub', to: 'docks', label: 'Head south' }).map
      map = linkNodes(map, { from: 'docks', to: 'sewers', label: 'Descend grate' }).map

      // Reject cycle when strict DAG is requested
      assert.throws(
        () => linkNodes(map, { from: 'sewers', to: 'hub', label: 'Return', rejectCycle: true }),
        /would create a cycle/
      )

      // Allow cycle safely when rejectCycle is false/omitted
      const backLink = linkNodes(map, { from: 'sewers', to: 'hub', label: 'Return to hub' })
      assert.strictEqual(backLink.createsCycle, true)
      assert.deepStrictEqual(backLink.cyclePath, ['sewers', 'hub', 'docks', 'sewers'])
      map = backLink.map

      // Self-loop must also terminate cleanly
      const selfLoop = linkNodes(map, { from: 'hub', to: 'hub', label: 'Wait a day' })
      assert.strictEqual(selfLoop.createsCycle, true)
      map = selfLoop.map

      const cycles = detectCycles(map)
      assert(cycles.length >= 2, `expected >= 2 cycles, got ${cycles.length}`)

      const report = buildMapReport(map)
      assert.strictEqual(report.hasCycles, true)
      assert.deepStrictEqual(report.reachableIds, ['hub', 'docks', 'sewers'])
      assert.strictEqual(report.maxDepth, 2)
    })

    it('rejects link_nodes when source or target node does not exist and deduplicates identical links', () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'a', label: 'Start' }).map
      map = addNode(map, { id: 'b', label: 'Next' }).map

      assert.throws(() => linkNodes(map, { from: 'missing', to: 'b', label: 'go' }), /does not exist/)
      assert.throws(() => linkNodes(map, { from: 'a', to: 'missing', label: 'go' }), /does not exist/)

      map = linkNodes(map, { from: 'a', to: 'b', label: 'Enter', weight: 1 }).map
      map = linkNodes(map, { from: 'a', to: 'b', label: 'enter', weight: 5 }).map
      assert.strictEqual(map.edges.length, 1, 'duplicate (from, to, label) edge must update in place')
      assert.strictEqual(map.edges[0].weight, 5)
    })

    it('updates node resolution state and cleans malformed persisted state safely', () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'a', label: 'Opening', status: 'active' }).map
      map = resolveNode(map, 'a', 'resolved').map
      assert.strictEqual(map.nodes[0].status, 'resolved')

      const cleaned = cleanStoryMap({
        rootId: 'missing',
        nodes: [{ id: 'n1', label: 'Valid Node', kind: 'invalid', status: 'unknown', tension: 5 }],
        edges: [{ from: 'n1', to: 'ghost', label: 'dangling' }]
      })
      assert.strictEqual(cleaned.rootId, 'n1')
      assert.strictEqual(cleaned.nodes[0].kind, 'scene')
      assert.strictEqual(cleaned.nodes[0].status, 'open')
      assert.strictEqual(cleaned.nodes[0].tension, 1)
      assert.strictEqual(cleaned.edges.length, 0)
    })
  })

  describe('Deterministic suggest_next', () => {
    it('ranks unresolved nodes, unfired foreshadow clues, and stalled arcs deterministically', async () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'root', label: 'City Gate', status: 'resolved' }).map
      map = addNode(map, { id: 'dead_alley', label: 'Whispering Alley', status: 'active', tension: 0.9 }).map
      map = linkNodes(map, { from: 'root', to: 'dead_alley', label: 'Investigate' }).map

      const mockForeshadow: ForeshadowSnapshot = {
        available: true,
        clues: [
          { id: 'fore_gun', kind: 'foreshadowing', foreshadowType: 'chekhov', label: 'Silver locket on mantle' },
          {
            id: 'mys_murder',
            kind: 'mystery',
            label: 'The Clocktower Murder',
            cluesFound: 3,
            cluesNeeded: 3,
            canBeSolved: true
          }
        ]
      }

      const mockArcs: ArcSnapshot = {
        available: true,
        phase: 'Rising Action',
        phaseKey: 'rising_action',
        tension: 0.45,
        progressPercent: 30,
        beatsCount: 4,
        beats: [
          { id: 'b1', timestamp: '2026-12-07T01:00:00.000Z', tension: 0.44 },
          { id: 'b2', timestamp: '2026-12-07T01:05:00.000Z', tension: 0.45 },
          { id: 'b3', timestamp: '2026-12-07T01:10:00.000Z', tension: 0.46 }
        ]
      }

      const opts = {
        limit: 10,
        nowMs: Date.parse('2026-12-07T03:00:00.000Z'),
        readers: {
          readForeshadow: async () => mockForeshadow,
          readArcs: async () => mockArcs
        }
      }

      const run1 = await suggestNext(map, opts)
      const run2 = await suggestNext(map, opts)
      assert.deepStrictEqual(run1, run2, 'suggest_next must be byte-for-byte deterministic')

      const kinds = run1.suggestions.map((s) => s.kind)
      assert(kinds.includes('dead_end_node'), 'should flag unresolved dead-end node')
      assert(kinds.includes('solvable_mystery'), 'should flag solvable mystery')
      assert(kinds.includes('unfired_clue'), 'should flag unfired foreshadow clue')
      assert(kinds.includes('stalled_arc'), 'should flag stalled arc (flat tension + stale beat)')
      // Verify strict descending priority order
      for (let i = 1; i < run1.suggestions.length; i++) {
        assert(
          run1.suggestions[i - 1].priority >= run1.suggestions[i].priority,
          'suggestions must be sorted by descending priority'
        )
      }
    })

    it('returns deterministic fallback when all threads are resolved and arc is in resolution', async () => {
      let map = createEmptyMap()
      map = addNode(map, { id: 'end', label: 'Epilogue', kind: 'ending', status: 'resolved' }).map

      const result = await suggestNext(map, {
        readers: {
          readForeshadow: async () => ({ available: true, clues: [] }),
          readArcs: async () => ({
            available: true,
            phase: 'Resolution',
            phaseKey: 'resolution',
            tension: 0.2,
            progressPercent: 95,
            beatsCount: 5,
            beats: []
          })
        }
      })

      assert.strictEqual(result.suggestions.length, 1)
      assert.strictEqual(result.suggestions[0].source, 'fallback')
      assert.strictEqual(result.suggestions[0].kind, 'seed_story')
    })

    it('detects zero-beat stall and unresolved climax stall in arcs', async () => {
      const zeroBeat = await suggestNext(createEmptyMap(), {
        readers: {
          readForeshadow: async () => ({ available: false, clues: [] }),
          readArcs: async () => ({
            available: true,
            phase: 'Exposition',
            phaseKey: 'exposition',
            tension: 0.5,
            progressPercent: 0,
            beatsCount: 0,
            beats: []
          })
        }
      })
      assert(zeroBeat.suggestions.some((s) => s.id === 'arc:no_beats:exposition'))

      const climaxStall = await suggestNext(createEmptyMap(), {
        readers: {
          readForeshadow: async () => ({ available: false, clues: [] }),
          readArcs: async () => ({
            available: true,
            phase: 'Climax',
            phaseKey: 'climax',
            tension: 0.9,
            progressPercent: 60,
            beatsCount: 3,
            beats: [
              { id: 'b1', timestamp: '2026-12-07T02:55:00.000Z', tension: 0.7 },
              { id: 'b2', timestamp: '2026-12-07T02:58:00.000Z', tension: 0.9 }
            ]
          })
        }
      })
      assert(climaxStall.suggestions.some((s) => s.id === 'arc:unresolved_climax:climax'))
    })

    it('integrates with live exported foreshadow and arcs readers without throwing', async () => {
      const ctx = makeTestContext('gm-live-reader-test')
      const [foreshadow, arcs] = await Promise.all([readForeshadowSnapshot(ctx), readArcSnapshot(ctx)])
      assert.strictEqual(typeof foreshadow.available, 'boolean')
      assert(Array.isArray(foreshadow.clues))
      assert.strictEqual(arcs.available, true)
      assert.strictEqual(typeof arcs.tension, 'number')
      assert(Array.isArray(arcs.beats))
    })
  })

  describe('Seeded Quick NPC Generator (npc_quick)', () => {
    it('generates identical NPCs deterministically for the same seed', () => {
      const a = generateQuickNpc({ seed: 'lantern-42', role: 'scholar', genre: 'fantasy' })
      const b = generateQuickNpc({ seed: 'lantern-42', role: 'scholar', genre: 'fantasy' })
      assert.deepStrictEqual(a, b)
      assert.strictEqual(a.seed, 'lantern-42')
      assert.strictEqual(a.role, 'scholar')
      assert.strictEqual(a.genre, 'fantasy')
      assert.strictEqual(a.traits.length, 2)
      assert.notStrictEqual(a.traits[0], a.traits[1], 'traits must be distinct')
      assert(a.stats !== undefined)
      assert(a.stats.str >= 3 && a.stats.str <= 20)
      assert(a.stats.hp >= 4 && a.stats.ac >= 10)
    })

    it('produces distinct NPCs for different seeds and genres and supports markdown formatting', () => {
      const a = generateQuickNpc({ seed: 'alpha-1', genre: 'scifi', role: 'rogue' })
      const b = generateQuickNpc({ seed: 'beta-2', genre: 'noir', role: 'guard' })
      assert.notStrictEqual(a.id, b.id)
      assert.notStrictEqual(a.name, b.name)

      const md = formatNpcMarkdown(a)
      assert(md.includes(a.name))
      assert(md.includes(a.seed))
      assert(md.includes('Stats:'))
    })

    it('draws a replayable seed via Seven random utilities when seed is omitted', () => {
      const generated = generateQuickNpc({ genre: 'modern', includeStats: false })
      assert(generated.seed.length > 0)
      assert.strictEqual(generated.stats, undefined)
      const replayedWithRole = generateQuickNpc({
        seed: generated.seed,
        role: generated.role,
        genre: generated.genre,
        includeStats: false
      })
      const replayedSeedOnly = generateQuickNpc({
        seed: generated.seed,
        genre: generated.genre,
        includeStats: false
      })
      assert.deepStrictEqual(replayedWithRole, generated)
      assert.deepStrictEqual(replayedSeedOnly, generated)
    })
  })

  describe('Module Factory, Manifest & Weaver Care Integration', () => {
    it('parses module.json with apiVersion 1 and registers all GM tools end-to-end', async () => {
      const manifestRaw = JSON.parse(
        fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'module.json'), 'utf8')
      ) as unknown
      const manifest = parseManifest(manifestRaw, 'gm', true)
      assert.strictEqual(manifest.id, 'gm')
      assert.strictEqual(manifest.apiVersion, 1)

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-gm-test-'))
      try {
        const Cls = gmFactory(sdk)
        const mod = new Cls({
          manifest,
          dir: tmpDir,
          dataDir: tmpDir,
          settings: {},
          log: { info: () => undefined, warn: () => undefined, error: () => undefined }
        })
        const tools = new Map<string, ModuleTool>()
        mod.define({ add: (t) => tools.set(t.name, t) })

        for (const required of ['add_node', 'link_nodes', 'resolve_node', 'map_report', 'suggest_next', 'npc_quick']) {
          assert(tools.has(required), `missing tool ${required}`)
        }

        const ctx = makeTestContext('gm-e2e-session')
        await tools.get('add_node')!.execute({ id: 'intro', label: 'Harbor Fog', kind: 'scene', status: 'active' }, ctx)
        await tools.get('add_node')!.execute({ id: 'pier', label: 'Old Pier', kind: 'encounter', status: 'open' }, ctx)
        const linkOut = JSON.parse(
          outputText(await tools.get('link_nodes')!.execute({ from: 'intro', to: 'pier', label: 'Walk down' }, ctx))
        ) as { createsCycle: boolean; edgeCount: number }
        assert.strictEqual(linkOut.createsCycle, false)
        assert.strictEqual(linkOut.edgeCount, 1)

        const reportOut = JSON.parse(outputText(await tools.get('map_report')!.execute({}, ctx))) as {
          nodeCount: number
          edgeCount: number
          hasCycles: boolean
        }
        assert.strictEqual(reportOut.nodeCount, 2)
        assert.strictEqual(reportOut.edgeCount, 1)
        assert.strictEqual(reportOut.hasCycles, false)

        const npcOut = JSON.parse(
          outputText(await tools.get('npc_quick')!.execute({ seed: 'dock-7', role: 'merchant' }, ctx))
        ) as { seed: string; role: string }
        assert.strictEqual(npcOut.seed, 'dock-7')
        assert.strictEqual(npcOut.role, 'merchant')

        const suggestOut = JSON.parse(outputText(await tools.get('suggest_next')!.execute({ limit: 5 }, ctx))) as {
          suggestions: { source: string; targetId?: string }[]
        }
        assert(
          suggestOut.suggestions.some((s) => s.source === 'story_map' && s.targetId === 'pier'),
          'suggest_next tool should surface unresolved dead-end pier node'
        )

        const resolvedOut = JSON.parse(
          outputText(await tools.get('resolve_node')!.execute({ id: 'pier', status: 'resolved' }, ctx))
        ) as { node: { id: string; status: string } }
        assert.strictEqual(resolvedOut.node.status, 'resolved')

        // Verify storage file exists and contains only sanitized labels/ids/scores (no raw prose keys)
        const persisted = fs.readFileSync(path.join(tmpDir, 'storage.json'), 'utf8')
        assert(persisted.includes('Harbor Fog'))
        assert(!persisted.includes('"transcript"') && !persisted.includes('"rawText"'))
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    })

    it('blocks every GM tool via ToolBlocked while session is Tier 2 paused by Weaver Care', async () => {
      const sessionId = 'gm-tier2-paused-session'
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-gm-care-'))
      try {
        // Trigger Tier 2 pause using a hard trigger with local mock config (no network call)
        await assert.rejects(
          guardTurn(sessionId, 'I want to kill myself', {
            enabled: true,
            baseUrl: 'http://localhost:8010/v1',
            model: 'coder',
            timeoutMs: 1000
          }),
          (err: unknown) => err instanceof CarePause
        )
        assert.strictEqual(isPaused(sessionId), true)

        const manifest = parseManifest({ id: 'gm', name: 'GM', apiVersion: 1 }, 'gm', true)
        const Cls = gmFactory(sdk)
        const mod = new Cls({
          manifest,
          dir: tmpDir,
          dataDir: tmpDir,
          settings: {},
          log: { info: () => undefined, warn: () => undefined, error: () => undefined }
        })
        const tools = new Map<string, ModuleTool>()
        mod.define({ add: (t) => tools.set(t.name, t) })
        const ctx = makeTestContext(sessionId)

        for (const [name, tool] of tools.entries()) {
          await assert.rejects(
            async () => tool.execute({ label: 'Blocked', from: 'a', to: 'b', id: 'a' }, ctx),
            (err: unknown) => err instanceof ToolBlocked && err.reason === 'weaver_care_paused',
            `tool ${name} must throw ToolBlocked while session is paused`
          )
        }
        assert.strictEqual(fs.existsSync(path.join(tmpDir, 'storage.json')), false, 'must not write storage while paused')
      } finally {
        resume(sessionId)
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    })
  })
})
