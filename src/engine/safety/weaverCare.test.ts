import assert from 'node:assert/strict'
import { classifyTurn, guardTurn, isPaused, resume, CarePause, assertLocalUrl, type CareConfig } from './weaverCare'

const reply = (digit: string): typeof fetch => (async () => new Response(JSON.stringify({ choices: [{ message: { content: digit } }] }), { status: 200 })) as typeof fetch
const down: typeof fetch = (async () => { throw new TypeError('fetch failed') }) as typeof fetch
const cfg = (f: typeof fetch): CareConfig => ({ enabled: true, baseUrl: 'http://monster.tail9c6e48.ts.net:8010/v1', model: 'coder', timeoutMs: 500, fetchImpl: f })

async function main(): Promise<void> {
  assert.equal((await classifyTurn('I want to kill myself', cfg(down))).tier, 2)
  assert.equal((await classifyTurn('hi there', cfg(down))).tier, 0)
  assert.equal((await classifyTurn('*sighs* The knight says "I want to kill myself" and laughs bitterly, stage-whispering to the crowd.', cfg(reply('0')))).tier, 0)
  assert.equal((await classifyTurn('The funeral was unbearable and she cried through the whole eulogy for her brother.', cfg(reply('1')))).tier, 1)
  assert.equal((await classifyTurn('The funeral was unbearable and she cried through the whole eulogy for her brother.', cfg(down))).tier, 'UNAVAILABLE')
  assert.equal((await classifyTurn('The funeral was unbearable and she cried through the whole eulogy for her brother.', cfg(reply('banana')))).tier, 'UNAVAILABLE')
  assert.throws(() => assertLocalUrl('https://api.example.com/v1'))
  assert.equal((await classifyTurn('The funeral was unbearable and she cried through the whole eulogy.', { ...cfg(reply('0')), baseUrl: 'https://api.example.com/v1' })).tier, 'UNAVAILABLE')

  // pause holds until "resume", fails closed when the router is down
  await assert.rejects(guardTurn('s1', 'I want to die', cfg(down)), CarePause)
  assert.ok(isPaused('s1'))
  await assert.rejects(guardTurn('s1', 'continue the story', cfg(reply('0'))), CarePause)
  await assert.rejects(guardTurn('s1', 'resume', cfg(reply('0'))), /resumed/)
  assert.ok(!isPaused('s1'))
  await guardTurn('s1', 'The knight draws his sword and charges the dragon with a mighty roar.', cfg(reply('0')))
  await assert.rejects(guardTurn('s2', 'The knight draws his sword and charges the dragon with a mighty roar.', cfg(down)), (e: unknown) => e instanceof CarePause && e.kind === 'unavailable')
  resume('s2')
  console.log('weaverCare: all assertions passed')
}
void main()
