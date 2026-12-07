import assert from 'node:assert/strict'
import {
  emptyState, addRenown, changeStanding, getStanding, awardTitle, setActiveTitle, suggestTitles,
  setDeitiesEnabled, changeFavour, report, promptInjection, tierFor, nextTier, sanitizeLabel,
  MAX_SCOPES, MAX_LOG,
} from './renown-impl'

let pass = 0
function t(name: string, fn: () => void): void {
  try { fn(); pass++; console.log('ok  ' + name) } catch (e) { console.log('FAIL ' + name + ': ' + (e as Error).message); process.exitCode = 1 }
}

t('tier thresholds', () => {
  assert.equal(tierFor(0).key, 'nobody'); assert.equal(tierFor(99).key, 'nobody')
  assert.equal(tierFor(100).key, 'known'); assert.equal(tierFor(15000).key, 'mythic')
  assert.equal(nextTier(100)?.key, 'notable'); assert.equal(nextTier(99999), null)
})
t('add_renown reports tier up', () => {
  const s = emptyState()
  const r = addRenown(s, 'honor', 120)
  assert.ok(!('error' in r) && r.tierUp === 'known' && r.total === 120)
  const r2 = addRenown(s, 'honor', 10)
  assert.ok(!('error' in r2) && r2.tierUp === null)
})
t('renown never below zero', () => {
  const s = emptyState(); addRenown(s, 'infamy', 50); addRenown(s, 'infamy', -500)
  assert.equal(s.total, 0); assert.equal(s.categories.infamy, 0)
})
t('invalid category / zero points rejected', () => {
  const s = emptyState()
  assert.ok('error' in addRenown(s, 'bogus', 5)); assert.ok('error' in addRenown(s, 'honor', 0))
  assert.ok('error' in addRenown(s, 'honor', 'abc'))
})
t('standing per faction/place, clamped, banded', () => {
  const s = emptyState()
  changeStanding(s, 'faction', 'Iron Guild', 50)
  let e = changeStanding(s, 'faction', 'iron guild', 80)
  assert.ok(!('error' in e) && e.score === 100 && e.standing === 'revered')
  assert.equal(s.scopes.length, 1)
  e = changeStanding(s, 'place', 'Harbor Town', -50)
  assert.ok(!('error' in e) && e.standing === 'hostile')
  assert.equal(getStanding(s, 'place', 'harbor town')?.score, -50)
  assert.equal(getStanding(s, 'place', 'nowhere'), null)
})
t('standing validation', () => {
  const s = emptyState()
  assert.ok('error' in changeStanding(s, 'planet', 'x', 5)); assert.ok('error' in changeStanding(s, 'faction', '', 5))
})
t('scope list capped', () => {
  const s = emptyState()
  for (let i = 0; i < MAX_SCOPES + 10; i++) changeStanding(s, 'place', 'p' + i, 5)
  assert.equal(s.scopes.length, MAX_SCOPES)
})
t('log capped', () => {
  const s = emptyState()
  for (let i = 0; i < MAX_LOG + 20; i++) addRenown(s, 'honor', 1)
  assert.equal(s.log.length, MAX_LOG)
})
t('titles: award, activate, switch, dedupe', () => {
  const s = emptyState()
  awardTitle(s, 'Wolf Slayer'); awardTitle(s, 'wolf slayer')
  assert.equal(s.titles.length, 1); assert.equal(s.activeTitle, 'wolf_slayer')
  awardTitle(s, 'Guild Friend', 'iron_guild', false)
  assert.equal(s.activeTitle, 'wolf_slayer')
  assert.ok(!('error' in setActiveTitle(s, 'guild friend')))
  assert.ok('error' in setActiveTitle(s, 'unearned'))
})
t('suggested titles from tier and standing', () => {
  const s = emptyState(); addRenown(s, 'honor', 600); changeStanding(s, 'faction', 'guild', 95)
  const sug = suggestTitles(s)
  assert.ok(sug.includes('notable') && sug.includes('friend_of_guild'))
  awardTitle(s, 'notable'); assert.ok(!suggestTitles(s).includes('notable'))
})
t('deity track off by default and gated', () => {
  const s = emptyState()
  assert.equal(s.deitiesEnabled, false)
  assert.ok('error' in changeFavour(s, 'sun', 10))
  assert.ok(!('deities' in report(s)))
  setDeitiesEnabled(s, true)
  const d = changeFavour(s, 'Sun Mother', 60)
  assert.ok(!('error' in d) && d.band === 'blessed')
  assert.ok('deities' in report(s))
})
t('free text is reduced to short slug labels', () => {
  const l = sanitizeLabel('Bob said: "I hate you!!" and then left the building for good and never came back')
  assert.ok(l.length <= 32 && !/[":!]/.test(l))
  const s = emptyState(); addRenown(s, 'honor', 5, 'He said "secret words" to the king and queen at court')
  assert.ok(s.log[0].why.length <= 24 && !/["\s]/.test(s.log[0].why))
})
t('prompt injection compact', () => {
  const s = emptyState(); addRenown(s, 'honor', 200); changeStanding(s, 'faction', 'guild', 50)
  const p = promptInjection(s)
  assert.ok(p.includes('tier=known') && p.includes('guild=friendly'))
})
console.log(`${pass} passed`)
