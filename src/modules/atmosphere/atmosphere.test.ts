import assert from 'node:assert/strict'
import {
  emptyState, setMood, getMood, trackTheme, themeReport, sanitizeLabel, clamp01, moodForIntensity, promptInjection, trendOf, MAX_SCENES,
} from './atmosphere-impl'

let pass = 0
function t(name: string, fn: () => void): void {
  try { fn(); pass++; console.log('ok  ' + name) } catch (e) { console.log('FAIL ' + name + ': ' + (e as Error).message); process.exitCode = 1 }
}

t('set/get mood roundtrip', () => {
  const s = emptyState()
  setMood(s, 'tavern', 'calm', 0.3)
  assert.equal(getMood(s, 'tavern')?.mood, 'calm')
  assert.equal(getMood(s)?.intensity, 0.3)
})
t('intensity clamped to 0-1', () => {
  assert.equal(clamp01(5), 1); assert.equal(clamp01(-2), 0); assert.equal(clamp01('x', 0.5), 0.5)
})
t('mood derived from intensity when omitted', () => {
  const s = emptyState()
  const r = setMood(s, 'duel', '', 0.9)
  assert.ok(!('error' in r) && r.mood === 'epic')
  assert.equal(moodForIntensity(0.1), 'peaceful'); assert.equal(moodForIntensity(0.7), 'tense')
})
t('same scene updates in place', () => {
  const s = emptyState()
  setMood(s, 'a', 'calm', 0.2); setMood(s, 'a', 'tense', 0.7)
  assert.equal(s.scenes.length, 1); assert.equal(getMood(s, 'a')?.mood, 'tense')
})
t('labels sanitized, free text truncated', () => {
  const label = sanitizeLabel('Bob said: "I hate you!!" and then left the building for good')
  assert.ok(label.length <= 32); assert.ok(!/[":!]/.test(label))
})
t('get_mood unknown scene returns null', () => {
  assert.equal(getMood(emptyState(), 'nope'), null)
})
t('track_theme accumulates beats', () => {
  const s = emptyState()
  trackTheme(s, 'Betrayal', 0.2); trackTheme(s, 'betrayal', 0.8)
  assert.equal(s.themes.length, 1); assert.equal(s.themes[0].beats.length, 2)
})
t('track_theme rejects empty label', () => {
  assert.ok('error' in trackTheme(emptyState(), '!!!', 0.5))
})
t('theme_report trends and dominant', () => {
  const s = emptyState()
  trackTheme(s, 'hope', 0.2); trackTheme(s, 'loss', 0.9); trackTheme(s, 'hope', 0.7)
  const r = themeReport(s)
  assert.equal(r.themes.find(x => x.theme === 'hope')?.trend, 'rising')
  assert.equal(r.dominant, 'loss')
  assert.equal(trendOf([{ beat: 1, strength: 0.9 }, { beat: 2, strength: 0.3 }]), 'falling')
})
t('theme_report shows mood shift', () => {
  const s = emptyState()
  setMood(s, 'one', 'peaceful', 0.1); setMood(s, 'two', 'epic', 0.9)
  assert.equal(themeReport(s).moodShift, 'peaceful(0.1) -> epic(0.9)')
})
t('scene cap enforced', () => {
  const s = emptyState()
  for (let i = 0; i < MAX_SCENES + 20; i++) setMood(s, 's' + i, 'calm', 0.3)
  assert.equal(s.scenes.length, MAX_SCENES)
})
t('prompt injection summarises', () => {
  const s = emptyState()
  setMood(s, 'x', 'tense', 0.7); trackTheme(s, 'fear', 0.8)
  assert.match(promptInjection(s), /tense.*fear/)
})
console.log(`${pass} passed`)
