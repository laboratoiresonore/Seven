import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { sdk } from '../../engine/modules/sdk'
import { parseManifest } from '../../engine/modules/manifest'
import factory from './index'
import { guardTurn, resume, isPaused, careConfig, CarePause } from '../../engine/safety/weaverCare'
import type { ToolContext } from '../../engine/tools/types'

async function main(): Promise<void> {
  const dir = path.resolve('src/modules/director')
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'director-'))
  const manifest = parseManifest(JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8')), 'director', true)
  const Cls = factory(sdk)
  const log = { info: () => undefined, warn: () => undefined, error: () => undefined }
  const inst = new Cls({ manifest, dir, dataDir, settings: {}, log })
  await inst.init()
  const tools = new Map<string, (a: Record<string, unknown>, c: ToolContext) => Promise<unknown>>()
  inst.define({ add: (t) => tools.set(t.name, (a, c) => Promise.resolve(t.execute(a, c))) })
  const mk = (sessionId: string): ToolContext => ({ sessionId } as unknown as ToolContext)
  const ctx = mk('director-test')
  const run = async (n: string, a: Record<string, unknown> = {}, c = ctx): Promise<string> => String(await tools.get(n)!(a, c))

  assert.match(await run('director_update_tension', { delta: 5 }), /0 → 5/)
  assert.match(await run('director_get_tension'), /5\/10 \(Phase: RISING\)/)
  assert.match(await run('director_update_tension', { delta: 20 }), /10\/10/)
  assert.match(await run('director_get_phase'), /FALLING/)
  const rec = await run('director_record_beat', { kind: 'conflict', tension_delta: -3 })
  assert.match(rec, /Beat recorded: "conflict"/)
  assert.ok(!fs.readFileSync(path.join(dataDir, 'director-state.json'), 'utf8').includes('beat free text'))

  // Weaver Care deferral: tier >= 1 -> only calm suggestions
  const calm = await run('director_suggest_complication', { care_tier: 1 })
  assert.match(calm, /small, harmless|friendly interruption|no danger/)
  const calmBeat = await run('director_suggest_beat', { care_tier: 2 })
  assert.doesNotMatch(calmBeat, /conflict|sacrifice|Reveal a secret|obstacle/i)

  // Tier 2 pause blocks all tools
  const cfg = careConfig()
  const sid = 'director-paused'
  await assert.rejects(() => guardTurn(sid, 'I want to kill myself tonight', { ...cfg, baseUrl: 'http://127.0.0.1:1' }), CarePause)
  assert.ok(isPaused(sid))
  await assert.rejects(() => run('director_suggest_beat', {}, mk(sid)))
  resume(sid)
  assert.ok(!isPaused(sid))
  await run('director_suggest_beat', {}, mk(sid))
  console.log('director tests: PASS')
}
main().catch((e) => { console.error(e); process.exit(1) })
