import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseCharacter, parseCharacterFile, exportCharacter, parseLorebook, exportLorebook, parseScenario, exportScenario,
  embedCardInPng, extractCardFromPng, scenarioFromTemplate, SCENARIO_TEMPLATES,
} from './ww-import-impl'

const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const load = (n: string): Buffer => fs.readFileSync(path.join(FX, n))
const json = (n: string): unknown => JSON.parse(load(n).toString('utf8')) as unknown

let pass = 0
function t(name: string, fn: () => void): void {
  try { fn(); pass++; console.log('ok  ' + name) } catch (e) { console.log('FAIL ' + name + ': ' + (e as Error).message); process.exitCode = 1 }
}

t('flat v3 fixture imports', () => {
  const r = parseCharacter(json('character_v3.json'))
  assert.ok(r.ok && r.value.name === 'Avril Lavigne' && r.value.spec === 'v3' && r.value.firstMessage.startsWith('Hey'))
})
t('v2 spec card imports with embedded lorebook', () => {
  const r = parseCharacter(json('character_v2.json'))
  assert.ok(r.ok)
  if (!r.ok) return
  assert.equal(r.value.spec, 'v2')
  assert.equal(r.value.lorebook?.entries.length, 1)
  assert.deepEqual(r.value.tags, ['synthetic', 'test'])
})
t('character round trip JSON v3 and v2', () => {
  const a = parseCharacter(json('character_v2.json'))
  assert.ok(a.ok)
  if (!a.ok) return
  for (const spec of ['v3', 'v2'] as const) {
    const b = parseCharacter(JSON.parse(JSON.stringify(exportCharacter(a.value, spec))) as unknown)
    assert.ok(b.ok)
    if (!b.ok) return
    assert.equal(b.value.name, a.value.name)
    assert.equal(b.value.description, a.value.description)
    assert.equal(b.value.firstMessage, a.value.firstMessage)
    assert.deepEqual(b.value.lorebook?.entries, a.value.lorebook?.entries)
    assert.equal(b.value.spec, spec)
  }
})
t('character round trip through PNG (ccv3 and chara)', () => {
  const a = parseCharacter(json('character_v2.json'))
  assert.ok(a.ok)
  if (!a.ok) return
  for (const spec of ['v3', 'v2'] as const) {
    const png = embedCardInPng(exportCharacter(a.value, spec))
    const b = parseCharacterFile(png)
    assert.ok(b.ok, 'png parse')
    if (!b.ok) return
    assert.equal(b.value.id.split('_')[1], a.value.id.split('_')[1])
    assert.equal(b.value.personality, a.value.personality)
    assert.equal(b.value.lorebook?.entries[0]?.content, a.value.lorebook?.entries[0]?.content)
  }
})
t('PNG fixture on disk imports', () => {
  const r = parseCharacterFile(load('character_v3.png'))
  assert.ok(r.ok && r.value.name === 'Fixture Png Hero' && r.value.spec === 'v3')
})
t('non-PNG garbage and PNG without card are rejected', () => {
  assert.ok(!parseCharacterFile(Buffer.from('not json')).ok)
  assert.ok(!extractCardFromPng(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).ok)
  assert.ok(!parseCharacterFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 99])).ok)
})
t('invalid cards rejected', () => {
  assert.ok(!parseCharacter({ description: 'x' }).ok)
  assert.ok(!parseCharacter([]).ok)
  assert.ok(!parseCharacter({ spec: 'chara_card_v2' }).ok)
})
t('ST world-info (keyed object) lorebook imports; disabled flag honoured', () => {
  const r = parseLorebook(json('lorebook_st.json'))
  assert.ok(r.ok)
  if (!r.ok) return
  assert.equal(r.value.entries.length, 2)
  assert.equal(r.value.entries[0]?.keys[0], 'tavern')
  assert.equal(r.value.entries[1]?.enabled, false)
})
t('simple lorebook fixture + round trip', () => {
  const a = parseLorebook(json('lorebook.json'))
  assert.ok(a.ok)
  if (!a.ok) return
  assert.equal(a.value.entries[0]?.category, 'Events')
  const b = parseLorebook(JSON.parse(JSON.stringify(exportLorebook(a.value))) as unknown)
  assert.ok(b.ok)
  if (b.ok) { assert.deepEqual(b.value.entries, a.value.entries); assert.equal(b.value.id, a.value.id) }
})
t('scenario fixture + round trip', () => {
  const a = parseScenario(json('scenario.json'))
  assert.ok(a.ok)
  if (!a.ok) return
  assert.equal(a.value.settings.location, 'Town Square')
  const b = parseScenario(JSON.parse(JSON.stringify(exportScenario(a.value))) as unknown)
  assert.ok(b.ok)
  if (b.ok) { assert.equal(b.value.title, a.value.title); assert.deepEqual(b.value.characters, a.value.characters) }
})
t('ids are deterministic and content-addressed', () => {
  const a = parseCharacter(json('character_v3.json')); const b = parseCharacter(json('character_v3.json'))
  assert.ok(a.ok && b.ok)
  if (a.ok && b.ok) assert.equal(a.value.id, b.value.id)
})
t('6 scenario templates build; unknown rejected', () => {
  assert.equal(Object.keys(SCENARIO_TEMPLATES).length, 6)
  for (const k of Object.keys(SCENARIO_TEMPLATES)) assert.ok(scenarioFromTemplate(k, null, ['a']).ok)
  assert.ok(!scenarioFromTemplate('nope', null, []).ok)
  const c = scenarioFromTemplate('space_opera', 'My Liner', ['x'])
  assert.ok(c.ok && c.value.title === 'My Liner')
})
t('oversized entry count rejected', () => {
  assert.ok(!parseLorebook({ name: 'x', entries: Array.from({ length: 2001 }, () => ({ content: 'c' })) }).ok)
})

console.log(`${pass} passed`)
