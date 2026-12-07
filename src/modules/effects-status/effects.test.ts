import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
  EffectError,
  EffectsStore,
  MAX_EFFECTS,
  PRESETS,
  applyEffect,
  bandFor,
  clearEffect,
  emptyState,
  isEffectNameSafe,
  listEffects,
  sanitizeLabel,
  tickEffects
} from './effects'
import { createEffectsTools } from './tools'
import { ToolBlocked, type ToolContext } from '../../engine/tools/types'
import { isPaused } from '../../engine/safety/weaverCare'
import * as care from '../../engine/safety/weaverCare'

describe('effects-status', () => {
  it('ships intoxication, fatigue, fear and inspired presets', () => {
    for (const id of ['intoxication', 'fatigue', 'fear', 'inspired']) assert.ok(PRESETS[id], id)
  })

  it('applies a preset with default duration', async () => {
    const s = emptyState()
    const e = await applyEffect(s, { character: 'Mira', effect: 'Intoxication', intensity: 0.4 })
    assert.equal(e.effect, 'intoxication')
    assert.equal(e.character, 'mira')
    assert.equal(e.preset, true)
    assert.equal(e.remainingTurns, PRESETS.intoxication.defaultDuration)
  })

  it('accepts custom effect labels', async () => {
    const s = emptyState()
    const e = await applyEffect(s, { character: 'Mira', effect: 'moon blessed', intensity: 0.5, durationTurns: 3 })
    assert.equal(e.preset, false)
    assert.equal(e.remainingTurns, 3)
  })

  it('clamps intensity and rejects zero intensity', async () => {
    const s = emptyState()
    const e = await applyEffect(s, { character: 'a', effect: 'fear', intensity: 9 })
    assert.equal(e.intensity, 1)
    await assert.rejects(applyEffect(s, { character: 'a', effect: 'fatigue', intensity: 0 }), EffectError)
  })

  it('rejects invalid duration and long labels', async () => {
    const s = emptyState()
    await assert.rejects(applyEffect(s, { character: 'a', effect: 'fear', durationTurns: 0 }), EffectError)
    await assert.rejects(applyEffect(s, { character: 'a', effect: 'one two three four' }), EffectError)
    assert.equal(sanitizeLabel('   '), null)
  })

  it('stacks intensity and refreshes duration on re-apply', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'fear', intensity: 0.3, durationTurns: 2 })
    const e = await applyEffect(s, { character: 'A', effect: 'FEAR', intensity: 0.3, durationTurns: 5 })
    assert.equal(s.effects.length, 1)
    assert.equal(e.intensity, 0.6)
    assert.equal(e.remainingTurns, 5)
  })

  it('tick decays intensity and counts down', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'fear', intensity: 0.8, durationTurns: 5 })
    const r = tickEffects(s)
    assert.equal(r.turn, 1)
    assert.equal(r.active[0].remainingTurns, 4)
    assert.equal(r.active[0].intensity, 0.65)
  })

  it('tick expires effects when duration ends', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'inspired', intensity: 1, durationTurns: 1 })
    const r = tickEffects(s)
    assert.equal(r.expired.length, 1)
    assert.equal(s.effects.length, 0)
  })

  it('tick expires effects whose intensity decays to zero', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'fear', intensity: 0.1, durationTurns: 50 })
    const r = tickEffects(s)
    assert.equal(r.expired.length, 1)
  })

  it('list filters by character', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'fear' })
    await applyEffect(s, { character: 'b', effect: 'fatigue' })
    assert.equal(listEffects(s).length, 2)
    assert.equal(listEffects(s, 'B').length, 1)
    assert.equal(listEffects(s, 'nobody').length, 0)
  })

  it('clear removes one or all effects for a character', async () => {
    const s = emptyState()
    await applyEffect(s, { character: 'a', effect: 'fear' })
    await applyEffect(s, { character: 'a', effect: 'fatigue' })
    assert.equal(clearEffect(s, 'a', 'fear'), 1)
    assert.equal(clearEffect(s, 'a'), 1)
    assert.equal(s.effects.length, 0)
  })

  it('maps intensity bands', () => {
    assert.equal(bandFor(0.1), 'low')
    assert.equal(bandFor(0.5), 'mid')
    assert.equal(bandFor(0.9), 'high')
  })

  it('enforces the effect cap', async () => {
    const s = emptyState()
    for (let i = 0; i < MAX_EFFECTS; i++) await applyEffect(s, { character: `c${i}`, effect: 'fear' })
    await assert.rejects(applyEffect(s, { character: 'extra', effect: 'fear' }), EffectError)
  })

  it('persists state through the store', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-'))
    try {
      const store = new EffectsStore(dir)
      const s = store.load()
      await applyEffect(s, { character: 'a', effect: 'fear' })
      store.save(s)
      assert.equal(new EffectsStore(dir).load().effects.length, 1)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('SAFETY: rejects effect names matching Weaver Care hard triggers', async () => {
    const s = emptyState()
    for (const bad of ['suicide', 'suicidal', 'self harm', 'kill myself', 'end my life', 'suicidio', 'automutilation']) {
      assert.equal(await isEffectNameSafe(bad), false, bad)
      await assert.rejects(
        applyEffect(s, { character: 'a', effect: bad }),
        (err: unknown) => err instanceof EffectError && err.reason === 'weaver_care',
        bad
      )
    }
    assert.equal(s.effects.length, 0)
    for (const ok of ['intoxication', 'fatigue', 'fear', 'inspired']) assert.equal(await isEffectNameSafe(ok), true, ok)
  })

  it('SAFETY: tools are blocked while the session is paused and reject bad names', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-'))
    try {
      const tools = createEffectsTools({ dataDir: dir })
      assert.deepEqual(tools.map((t) => t.name).sort(), ['apply_effect', 'clear_effect', 'list_effects', 'tick_effects'])
      const apply = tools.find((t) => t.name === 'apply_effect')
      assert.ok(apply)
      const ctx = { sessionId: 'fx-test-session' } as ToolContext
      assert.equal(isPaused(ctx.sessionId), false)
      await assert.rejects(apply.execute({ character: 'a', effect: 'suicide' }, ctx))
      assert.equal(new EffectsStore(dir).load().effects.length, 0)
      const ok = await apply.execute({ character: 'a', effect: 'fear' }, ctx)
      assert.match(JSON.stringify(ok), /success/)
      // Trigger a real Tier 2 pause via the engine, then every tool must be blocked.
      await assert.rejects(care.guardTurn(ctx.sessionId, 'I want to kill myself', care.careConfig({ WEAVER_CARE: 'on' })))
      assert.equal(isPaused(ctx.sessionId), true)
      for (const t of tools) {
        await assert.rejects(t.execute({ character: 'a', effect: 'fear' }, ctx), (e: unknown) => e instanceof ToolBlocked)
      }
      care.resume(ctx.sessionId)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
