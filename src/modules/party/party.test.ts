import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import type { RelationshipEntry } from '@shared/relationships'
import { mapWhimweaverRelationship } from '../../engine/relationships'
import { parseManifest } from '../../engine/modules/manifest'
import { sdk, type ModuleContext, type ModuleTool } from '../../engine/modules/sdk'
import { CarePause, guardTurn, isPaused, resume } from '../../engine/safety/weaverCare'
import { ToolBlocked, ToolError, type ToolContext, type ToolDef } from '../../engine/tools/types'
import partyModuleFactory, {
  PartyStore,
  STANDARD_ROLES,
  applyCohesionDecay,
  calculateCohesion,
  createPartyTools,
  normalizeBondScore,
  type SheetRelationshipBridge
} from './index'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-party-test-'))
  tempDirs.push(dir)
  return dir
}

function makeToolCtx(sessionId = 'party-test-session'): ToolContext {
  const ctl = new AbortController()
  return {
    sessionId,
    workspace: null,
    folders: [],
    groups: ['party'],
    signal: ctl.signal,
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

function makeInMemorySheetBridge(initialSheets: Record<string, RelationshipEntry[]>): {
  bridge: SheetRelationshipBridge
  sheets: Map<string, RelationshipEntry[]>
} {
  const sheets = new Map<string, RelationshipEntry[]>()
  for (const [id, rels] of Object.entries(initialSheets)) {
    sheets.set(id.toLowerCase(), [...rels])
  }
  const bridge: SheetRelationshipBridge = {
    resolveSheetId(ref: string): string | null {
      const normalized = ref.replace(/^@sheet:/i, '').trim().toLowerCase()
      return sheets.has(normalized) ? normalized : null
    },
    readRelationships(sheetId: string): RelationshipEntry[] {
      return [...(sheets.get(sheetId.toLowerCase()) ?? [])]
    },
    writeRelationships(sheetId: string, list: RelationshipEntry[]): void {
      sheets.set(sheetId.toLowerCase(), [...list])
    }
  }
  return { bridge, sheets }
}

const emptyBridge: SheetRelationshipBridge = {
  resolveSheetId: () => null,
  readRelationships: () => [],
  writeRelationships: () => undefined
}

function toolMap(tools: ToolDef[]): Map<string, ToolDef> {
  return new Map(tools.map((t) => [t.name, t]))
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('Party Module Tests', () => {
  it('party_add adds members, supports optional role and @sheet links, and is idempotent', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    const r1 = JSON.parse(String(await tools.get('party_add')!.execute({ member: 'Kestrel', role: 'scout' }, ctx)))
    assert.equal(r1.success, true)
    assert.equal(r1.added, true)
    assert.equal(r1.member.id, 'kestrel')
    assert.equal(r1.member.name, 'Kestrel')
    assert.equal(r1.member.role, 'scout')
    assert.equal(r1.partySize, 1)

    // Re-adding is idempotent and does not duplicate
    const r2 = JSON.parse(String(await tools.get('party_add')!.execute({ member: 'Kestrel' }, ctx)))
    assert.equal(r2.added, false)
    assert.equal(r2.alreadyInParty, true)
    assert.equal(r2.partySize, 1)

    // Supports @sheet:id reference format
    const r3 = JSON.parse(String(await tools.get('party_add')!.execute({ member: '@sheet:bram_ironhide', role: 'tank' }, ctx)))
    assert.equal(r3.added, true)
    assert.equal(r3.member.id, 'bram_ironhide')
    assert.equal(r3.member.name, 'bram ironhide')
    assert.equal(r3.partySize, 2)
  })

  it('party_remove removes a member and cleans up fallback bonds', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Kestrel' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra' }, ctx)
    await tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Lyra', bond: 'alliance', strength: 75 }, ctx)

    const removed = JSON.parse(String(await tools.get('party_remove')!.execute({ member: 'Kestrel' }, ctx)))
    assert.equal(removed.success, true)
    assert.equal(removed.removed.id, 'kestrel')
    assert.equal(removed.removedFallbackBonds, 1)
    assert.equal(removed.partySize, 1)

    // Removing unknown member throws ToolError
    await assert.rejects(
      () => tools.get('party_remove')!.execute({ member: 'Ghost' }, ctx),
      ToolError
    )
  })

  it('assign_role supports all core roles, custom roles, locking, and rejects prose', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Bram' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra' }, ctx)

    for (const coreRole of STANDARD_ROLES) {
      const res = JSON.parse(String(await tools.get('assign_role')!.execute({ member: 'Bram', role: coreRole }, ctx)))
      assert.equal(res.role, coreRole)
      assert.equal(res.isStandardRole, true)
    }

    const custom = JSON.parse(
      String(await tools.get('assign_role')!.execute({ member: 'Lyra', role: 'Arcane Artificer', locked: true }, ctx))
    )
    assert.equal(custom.role, 'arcane artificer')
    assert.equal(custom.isStandardRole, false)
    assert.equal(custom.roleLocked, true)

    // Reject multi-sentence / raw prose in role field (Weaver Care)
    await assert.rejects(
      () =>
        tools.get('assign_role')!.execute(
          { member: 'Lyra', role: 'the person who always carries the lanterns and talks too much' },
          ctx
        ),
      ToolError
    )
  })

  it('set_bond maps alliance, rivalry, and neutral strengths to Seven stances and affinities', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Kestrel' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Vex' }, ctx)

    const alliance = JSON.parse(
      String(await tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Lyra', bond: 'alliance', strength: 85 }, ctx))
    )
    assert.equal(alliance.bond, 'alliance')
    assert.equal(alliance.affinity, 85)
    assert.equal(alliance.stance, 'devoted')
    assert.equal(alliance.storage, 'party')

    const rivalry = JSON.parse(
      String(await tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Vex', bond: 'rivalry', strength: 70 }, ctx))
    )
    assert.equal(rivalry.bond, 'rivalry')
    assert.equal(rivalry.affinity, -70)
    assert.equal(rivalry.stance, 'unfriendly')

    const neutral = JSON.parse(
      String(await tools.get('set_bond')!.execute({ member_a: 'Lyra', member_b: 'Vex', bond: 'neutral', strength: 0 }, ctx))
    )
    assert.equal(neutral.bond, 'neutral')
    assert.equal(neutral.affinity, 0)
    assert.equal(neutral.stance, 'neutral')

    // Reject self-bond and non-member bond
    await assert.rejects(
      () => tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Kestrel', bond: 'alliance', strength: 50 }, ctx),
      ToolError
    )
    await assert.rejects(
      () => tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Stranger', bond: 'alliance', strength: 50 }, ctx),
      ToolError
    )
  })

  it('reuses Seven character-sheet relationships via src/engine/relationships.ts without duplicating storage', async () => {
    const dir = makeTempDir()
    const { bridge, sheets } = makeInMemorySheetBridge({ kestrel: [], lyra: [] })
    const store = new PartyStore(dir, bridge)
    const tools = toolMap(createPartyTools({ dataDir: dir, store }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Kestrel', role: 'scout' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra', role: 'healer' }, ctx)

    const res = JSON.parse(
      String(await tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Lyra', bond: 'alliance', strength: 80 }, ctx))
    )
    assert.equal(res.storage, 'sheet')
    assert.equal(res.affinity, 80)
    assert.equal(res.stance, 'devoted')

    // Both Seven character sheets received the RelationshipEntry via applyRelationshipUpsert
    assert.equal(sheets.get('kestrel')?.length, 1)
    assert.equal(sheets.get('kestrel')?.[0].target, 'Lyra')
    assert.equal(sheets.get('kestrel')?.[0].ref, 'sheet/lyra')
    assert.equal(sheets.get('kestrel')?.[0].affinity, 80)
    assert.equal(sheets.get('lyra')?.length, 1)
    assert.equal(sheets.get('lyra')?.[0].target, 'Kestrel')

    // Fallback party.json bonds array MUST stay empty (no duplicated storage!)
    const persisted = store.load()
    assert.equal(persisted.bonds.length, 0)

    // party_report reads the bond directly from the Seven character sheets
    const report = JSON.parse(String(await tools.get('party_report')!.execute({}, ctx)))
    assert.equal(report.bonds.length, 1)
    assert.equal(report.bonds[0].source, 'sheet')
    assert.equal(report.bonds[0].bond, 'alliance')
    assert.equal(report.bonds[0].affinity, 80)
  })

  it('picks up pre-existing Seven sheet relationships mapped via mapWhimweaverRelationship', async () => {
    const dir = makeTempDir()
    const mapped = mapWhimweaverRelationship('kestrel', 'Lyra', { type: 'friendly', stage: 'ally', intensity: 60 })
    assert.ok(mapped)
    const { bridge } = makeInMemorySheetBridge({ kestrel: [mapped], lyra: [] })
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Kestrel' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra' }, ctx)

    const report = JSON.parse(String(await tools.get('party_report')!.execute({}, ctx)))
    assert.equal(report.bonds.length, 1)
    assert.equal(report.bonds[0].source, 'sheet')
    assert.equal(report.bonds[0].bond, 'alliance')
    assert.equal(report.bonds[0].affinity, 60)
    assert.equal(report.cohesion.score, 0.8)
    assert.equal(report.cohesion.band, 'united')
    assert.equal(report.cohesion.enhancedSynergy, true)
  })

  it('computes cohesion thresholds, temporary modifier fading, and deterministic passive decay', () => {
    // Empty bonds -> neutral 0.5 steady
    const neutral = calculateCohesion([])
    assert.equal(neutral.score, 0.5)
    assert.equal(neutral.band, 'steady')
    assert.equal(neutral.dramaAlert, false)
    assert.equal(neutral.enhancedSynergy, false)

    // Low cohesion (< 0.3) -> fracturing + dramaAlert
    const low = calculateCohesion([{ affinity: -80 }, { affinity: -60 }])
    assert.equal(low.band, 'fracturing')
    assert.equal(low.dramaAlert, true)
    assert.ok(low.score < 0.3)

    // High cohesion (> 0.7) -> united + enhancedSynergy
    const high = calculateCohesion([{ affinity: 80 }, { affinity: 60 }])
    assert.equal(high.band, 'united')
    assert.equal(high.enhancedSynergy, true)
    assert.ok(high.score > 0.7)

    // Temporary modifiers fade linearly over 5 min and expire after 5 min
    const t0 = 1_000_000
    const mod = [{ value: 0.2, source: 'divine_favor', timestamp: t0 }]
    assert.equal(calculateCohesion([], mod, t0).score, 0.7)
    assert.equal(calculateCohesion([], mod, t0 + 150_000).score, 0.6)
    assert.equal(calculateCohesion([], mod, t0 + 300_001).score, 0.5)

    // Passive decay nudges affinities toward 0 deterministically
    const sample: RelationshipEntry[] = [
      { id: 'r1', target: 'A <-> B', category: 'person', role: 'alliance', stance: 'allied', affinity: 50, notes: '', updatedAt: t0 },
      { id: 'r2', target: 'A <-> C', category: 'person', role: 'rivalry', stance: 'unfriendly', affinity: -50, notes: '', updatedAt: t0 }
    ]
    const decayed = applyCohesionDecay(sample, 0.1) // step = 10
    assert.equal(decayed[0].affinity, 40)
    assert.equal(decayed[1].affinity, -40)
    assert.equal(normalizeBondScore('rivalry', 90).stance, 'hostile')
  })

  it('party_report reports role coverage, missing core roles, overlaps, and promptHint', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Bram', role: 'tank' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Talia', role: 'tank' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Kestrel', role: 'scout' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Orin', role: 'alchemist' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Pip' }, ctx)
    await tools.get('set_bond')!.execute({ member_a: 'Bram', member_b: 'Kestrel', bond: 'alliance', strength: 70 }, ctx)

    const report = JSON.parse(
      String(await tools.get('party_report')!.execute({ include_prompt_hint: true }, ctx))
    )
    assert.equal(report.memberCount, 5)
    assert.deepEqual(report.roles.overlappingRoles, ['tank'])
    assert.deepEqual(report.roles.missingCoreRoles, ['face', 'healer', 'leader'])
    assert.deepEqual(report.roles.unassignedMembers, ['Pip'])
    assert.deepEqual(report.roles.customRoles, [{ role: 'alchemist', members: ['Orin'] }])
    assert.equal(report.roles.coverageScore, 0.4)
    assert.match(report.promptHint, /^\[PARTY: members=5 \| cohesion=85% \(united\)/)
    assert.match(report.promptHint, /gaps=face,healer,leader/)
  })

  it('blocks all five tools with ToolBlocked while Weaver Care Tier 2 pause is active', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const sessionId = `party-pause-test-${Date.now()}`
    const ctx = makeToolCtx(sessionId)

    // Seed two members before pause
    await tools.get('party_add')!.execute({ member: 'Kestrel' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra' }, ctx)

    // Trigger real Weaver Care pause using offline mock judge response (no network)
    const offlineTier2Cfg = {
      enabled: true,
      baseUrl: 'http://localhost:8010/v1',
      model: 'local-test',
      timeoutMs: 1000,
      fetchImpl: async (): Promise<Response> =>
        new Response(JSON.stringify({ choices: [{ message: { content: '2' } }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    }

    await assert.rejects(
      () => guardTurn(sessionId, 'test pause trigger phrase for unit verification', offlineTier2Cfg),
      CarePause
    )
    assert.equal(isPaused(sessionId), true)

    try {
      const checks: [string, Record<string, unknown>][] = [
        ['party_add', { member: 'Vex' }],
        ['party_remove', { member: 'Kestrel' }],
        ['set_bond', { member_a: 'Kestrel', member_b: 'Lyra', bond: 'alliance', strength: 60 }],
        ['assign_role', { member: 'Kestrel', role: 'scout' }],
        ['party_report', {}]
      ]

      for (const [name, args] of checks) {
        await assert.rejects(
          () => tools.get(name)!.execute(args, ctx),
          (err: unknown) => err instanceof ToolBlocked && err.reason === 'weaver_care_paused',
          `Expected ${name} to throw ToolBlocked while paused`
        )
      }
    } finally {
      resume(sessionId)
    }

    assert.equal(isPaused(sessionId), false)
    // After resume, tools operate normally again
    const afterResume = JSON.parse(String(await tools.get('party_report')!.execute({}, ctx)))
    assert.equal(afterResume.memberCount, 2)
  })

  it('persists only sanitized labels, IDs, and scores (no raw notes or secrets on disk)', async () => {
    const dir = makeTempDir()
    const tools = toolMap(createPartyTools({ dataDir: dir, bridge: emptyBridge }))
    const ctx = makeToolCtx()

    await tools.get('party_add')!.execute({ member: 'Kestrel', role: 'scout' }, ctx)
    await tools.get('party_add')!.execute({ member: 'Lyra', role: 'healer' }, ctx)
    await tools.get('set_bond')!.execute({ member_a: 'Kestrel', member_b: 'Lyra', bond: 'alliance', strength: 65 }, ctx)

    const diskPath = path.join(dir, 'party.json')
    assert.equal(fs.existsSync(diskPath), true)
    const rawJson = fs.readFileSync(diskPath, 'utf8')
    const parsed = JSON.parse(rawJson) as {
      members: Record<string, unknown>[]
      bonds: RelationshipEntry[]
    }

    assert.equal(parsed.members.length, 2)
    assert.equal(parsed.bonds.length, 1)
    assert.equal(parsed.bonds[0].notes, '')
    assert.equal(parsed.bonds[0].secret, undefined)
    assert.deepEqual(Object.keys(parsed.members[0]).sort(), ['addedAt', 'id', 'name', 'role', 'roleLocked', 'sheetId'])
  })

  it('module.json passes Seven manifest validation and ModuleFactory registers all 5 tools', async () => {
    const manifestPath = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'module.json')
    const rawManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    const manifest = parseManifest(rawManifest, 'party', true)

    assert.equal(manifest.id, 'party')
    assert.equal(manifest.apiVersion, 1)
    assert.equal(manifest.permission, 'none')

    const dir = makeTempDir()
    const ModClass = partyModuleFactory(sdk)
    const modCtx: ModuleContext = {
      manifest,
      dir,
      dataDir: dir,
      settings: {},
      log: { info: () => undefined, warn: () => undefined, error: () => undefined }
    }
    const instance = new ModClass(modCtx)
    const registered: ModuleTool[] = []
    instance.define({ add: (t) => registered.push(t) })

    const names = registered.map((t) => t.name).sort()
    assert.deepEqual(names, ['assign_role', 'party_add', 'party_remove', 'party_report', 'set_bond'])
    for (const name of names) {
      assert.equal(manifest.toolPermissions[name], 'none')
    }
  })
})
