import { describe, it } from 'node:test'
import { strictEqual, ok } from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __testDir = path.dirname(path.dirname(__filename))

// Import validators
const { validateStory, validateStoryCollection, storyToSevenBeats, loadStory, exportStory, validateStoriesInDir } = await import(path.join(__testDir, 'src', 'shared', 'story', 'validator.ts'))
const { createStoryboardFromStory, importStoryFile, exportStoryboard } = await import(path.join(__testDir, 'scripts', 'import-story.ts'))

// Test story data
const testStory = {
  id: 'test-story',
  title: 'Test Story',
  goal: 'Complete the test',
  forbiddenOutcomes: ['fail', 'error'],
  beats: [
    { id: 'beat1', text: 'First beat' },
    { id: 'beat2', text: 'Second beat with image', image: 'test.png' },
  ],
}

describe('Story Validator Tests', () => {
  it('should validate a valid story', () => {
    const result = validateStory(testStory)
    ok(result.valid, 'Story should be valid')
    ok(result.data !== undefined, 'Should have data')
    strictEqual(result.data?.title, 'Test Story')
  })

  it('should reject invalid story (missing required fields)', () => {
    const result = validateStory({ id: 'incomplete' })
    ok(!result.valid, 'Story should be invalid')
    ok(result.errors.length > 0, 'Should have errors')
  })

  it('should convert story beats to Seven format', () => {
    const beats = storyToSevenBeats(testStory)
    strictEqual(beats.length, 2)
    strictEqual(beats[0].do, 'narrate')
    strictEqual(beats[0].who, null)
  })

  it('should export story to JSON', () => {
    const json = exportStory(testStory)
    const parsed = JSON.parse(json)
    strictEqual(parsed.id, 'test-story')
    strictEqual(parsed.title, 'Test Story')
  })

  it('should create storyboard from story', () => {
    const storyboard = createStoryboardFromStory(testStory)
    ok(storyboard.storyboardId.startsWith('story_'))
    strictEqual(storyboard.nodes.length, 4) // curtain + 2 beats + curtain
  })

  it('should validate and import story file', async () => {
    const samplePath = path.join(__testDir, 'src', 'shared', 'story', 'samples', 'forest-quest.json')
    if (fs.existsSync(samplePath)) {
      const result = await importStoryFile(samplePath)
      ok(result.valid, 'Sample file should be valid')
      ok(result.data !== undefined, 'Should have storyboard data')
    }
  })

  it('should validate directory of stories', async () => {
    const samplesDir = path.join(__testDir, 'src', 'shared', 'story', 'samples')
    if (fs.existsSync(samplesDir)) {
      const result = await validateStoriesInDir(samplesDir)
      ok(result.total > 0, 'Should find stories')
      ok(result.valid > 0, 'Should have valid stories')
    }
  })
})
