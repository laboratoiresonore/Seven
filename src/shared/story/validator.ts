import fs from 'node:fs'
import path from 'node:path'
import { StorySchema, StoryCollectionSchema, type Story, type StoryCollection } from './schema.js'
import type { ZodError } from 'zod'

/**
 * Validate a story object against the schema.
 * Returns { valid: true, data } or { valid: false, errors: string[] }
 */
export function validateStory(input: unknown): { valid: boolean; data?: Story; errors: string[] } {
  const result = StorySchema.safeParse(input)
  if (result.success) {
    return { valid: true, data: result.data, errors: [] }
  }
  // Zod v4 uses issues, not errors
  const zodError = result.error as unknown as ZodError<{}>;
  const errors = (zodError as any).issues.map((e: any) => `${e.path?.join('.') ?? 'unknown'}: ${e.message}`);
  return { valid: false, errors };
}

/**
 * Validate a story collection (multiple stories in one file).
 */
export function validateStoryCollection(input: unknown): { valid: boolean; data?: StoryCollection; errors: string[] } {
  const result = StoryCollectionSchema.safeParse(input)
  if (result.success) {
    return { valid: true, data: result.data, errors: [] }
  }
  const zodError = result.error as unknown as ZodError<{}>
  const errors = (zodError as any).issues.map((e: any) => `${e.path.join('.')}: ${e.message}`)
  return { valid: false, errors }
}

/**
 * Load and validate a story from a JSON/YAML file.
 * Supports both .json and .yml/.yaml extensions.
 */
export async function loadStory(filePath: string): Promise<{ valid: boolean; data?: Story; errors: string[] }> {
  const ext = path.extname(filePath).toLowerCase()
  let content: unknown

  if (ext === '.json') {
    try {
      content = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    } catch (err) {
      return { valid: false, errors: [`Failed to parse JSON: ${(err as Error).message}`] }
    }
  } else if (ext === '.yml' || ext === '.yaml') {
    try {
      // YAML support via gray-matter (already in package.json)
      const grayMatter = await import('gray-matter')
      const matter = grayMatter.read(filePath)
      content = matter.data
    } catch (err) {
      return { valid: false, errors: [`Failed to parse YAML: ${(err as Error).message}`] }
    }
  } else {
    return { valid: false, errors: [`Unsupported file extension: ${ext}. Use .json, .yml, or .yaml`] }
  }

  return validateStory(content)
}

/**
 * Load and validate a story collection from a file.
 */
export async function loadStoryCollection(filePath: string): Promise<{ valid: boolean; data?: StoryCollection; errors: string[] }> {
  const ext = path.extname(filePath).toLowerCase()
  let content: unknown

  if (ext === '.json') {
    try {
      content = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    } catch (err) {
      return { valid: false, errors: [`Failed to parse JSON: ${(err as Error).message}`] }
    }
  } else if (ext === '.yml' || ext === '.yaml') {
    try {
      const grayMatter = await import('gray-matter')
      const matter = grayMatter.read(filePath)
      content = matter.data
    } catch (err) {
      return { valid: false, errors: [`Failed to parse YAML: ${(err as Error).message}`] }
    }
  } else {
    return { valid: false, errors: [`Unsupported file extension: ${ext}. Use .json, .yml, or .yaml`] }
  }

  return validateStoryCollection(content)
}

/**
 * Export a story to JSON format (for distribution).
 */
export function exportStory(story: Story): string {
  return JSON.stringify(story, null, 2)
}

/**
 * Export a story collection to JSON format.
 */
export function exportStoryCollection(collection: StoryCollection): string {
  return JSON.stringify(collection, null, 2)
}

/**
 * Convert story data to Seven's StoryBeat format for storyboard integration.
 */
export function storyToSevenBeats(story: Story): Array<{ do: 'narrate'; who: null; text: string; mood?: string | null; view?: string | null; sound?: string | null; flash?: string | null; shake: boolean; seconds?: number | null }> {
  return story.beats.map(beat => ({
    do: 'narrate' as const,
    who: null,
    text: beat.text,
    mood: null,
    view: null,
    sound: null,
    flash: null,
    shake: false,
    seconds: null,
  }))
}

/**
 * Validate all stories in a directory and report issues.
 * Returns summary and detailed error list.
 */
export async function validateStoriesInDir(dirPath: string): Promise<{
  total: number
  valid: number
  invalid: number
  errors: Array<{ file: string; errors: string[]; storyId?: string }>
}> {
  const files = fs.readdirSync(dirPath)
    .filter(f => f.endsWith('.json') || f.endsWith('.yml') || f.endsWith('.yaml'))
    .map(f => path.join(dirPath, f))

  const result = {
    total: files.length,
    valid: 0,
    invalid: 0,
    errors: [] as Array<{ file: string; errors: string[]; storyId?: string }>,
  }

  for (const file of files) {
    const filename = path.basename(file)
    const ext = path.extname(filename)
    let content: unknown

    try {
      if (ext === '.json') {
        content = JSON.parse(fs.readFileSync(file, 'utf8'))
      } else {
        const grayMatter = (await import('gray-matter'))
        content = grayMatter.read(file).data
      }
    } catch (err) {
      result.errors.push({
        file: filename,
        errors: [`Parse error: ${(err as Error).message}`],
      })
      result.invalid++
      continue
    }

    // Try parsing as single story
    const storyResult = StorySchema.safeParse(content)
    if (storyResult.success) {
      result.valid++
      continue
    }

    // Try parsing as collection
    const collectionResult = StoryCollectionSchema.safeParse(content)
    if (collectionResult.success) {
      result.valid += collectionResult.data.stories.length
      continue
    }

    // Both failed - report errors
    const storyErrors = (storyResult.error as ZodError<any>).issues.map((e: any) => `${e.path.join('.')}: ${e.message}`)
    const collectionErrors = (collectionResult.error as ZodError<any>).issues.map((e: any) => `${e.path.join('.')}: ${e.message}`)
    result.errors.push({
      file: filename,
      errors: [...storyErrors, ...collectionErrors],
    })
    result.invalid++
  }

  return result
}
