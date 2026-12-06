import fs from 'node:fs'
import path from 'node:path'
import type { Story } from '@shared/story/schema'
import type { StoryNodeData } from '@shared/game/storyboards/types'
import { storyToSevenBeats } from '@shared/story/validator.js'

/**
 * Import a story file into Seven's storyboard format.
 * Converts story beats to narration nodes that can be used in Seven's story engine.
 */

/**
 * Create a full storyboard from a story file.
 */
export function createStoryboardFromStory(story: Story): {
  storyboardId: string
  title: string
  nodes: Array<{ kind: string; id: string; data: StoryNodeData; edges?: any[] }>
  edges: Array<{ id: string; fromNodeId: string; fromPort: string; toNodeId: string; toPort?: string }>
} {
  const storyboardId = `story_${story.id}`
  const nodes: Array<{ kind: string; id: string; data: StoryNodeData }> = []
  const edges: Array<{ id: string; fromNodeId: string; fromPort: string; toNodeId: string }> = []

  // Curtain node (entry point)
  const curtainId = 'curtain_start'
  nodes.push({
    kind: 'curtain',
    id: curtainId,
    data: {
      title: 'Start',
      curtainMode: 'fade_black',
    },
  })

  // Each beat becomes a narration node
  let prevNodeId: string | null = null
  let beatIndex = 0

  for (const beat of story.beats) {
    const beatId = `narration_${beat.id}`
    const beatNodeData: StoryNodeData = {
      text: beat.text,
      image: beat.image || undefined,
      frameImage: beat.image || undefined,
      narrator: {
        agentId: null,
        voice: null,
      },
    }

    nodes.push({
      kind: 'narration',
      id: beatId,
      data: beatNodeData,
    })

    // Create edge from previous node
    if (prevNodeId) {
      edges.push({
        id: `edge_${prevNodeId}_${beatId}`,
        fromNodeId: prevNodeId,
        fromPort: 'next',
        toNodeId: beatId,
      })
    } else {
      // First beat connects from curtain
      edges.push({
        id: `edge_${curtainId}_narration_${beatIndex}`,
        fromNodeId: curtainId,
        fromPort: 'next',
        toNodeId: beatId,
      })
    }

    prevNodeId = beatId
    beatIndex++
  }

  // End node (curtain for exit)
  const endId = 'curtain_end'
  nodes.push({
    kind: 'curtain',
    id: endId,
    data: {
      title: 'End',
      curtainMode: 'fade_black',
    },
  })

  if (prevNodeId) {
    edges.push({
      id: `edge_${prevNodeId}_${endId}`,
      fromNodeId: prevNodeId,
      fromPort: 'next',
      toNodeId: endId,
    })
  }

  return {
    storyboardId,
    title: story.title,
    nodes,
    edges,
  }
}

/**
 * Import a story file from disk and convert to storyboard.
 */
export async function importStoryFile(filePath: string): {
  valid: boolean
  data?: any
  errors: string[]
} {
  try {
    const content = fs.readFileSync(filePath, 'utf8')
    const ext = path.extname(filePath).toLowerCase()

    let json: unknown
    if (ext === '.json') {
      json = JSON.parse(content)
    } else if (ext === '.yml' || ext === '.yaml') {
      const grayMatter = await import('gray-matter')
      json = grayMatter.read(filePath).data
    } else {
      return {
        valid: false,
        errors: [`Unsupported file extension: ${ext}. Use .json`],
      }
    }

    // Validate as Story
    const { validateStory } = await import('@shared/story/validator')
    const validation = validateStory(json)

    if (!validation.valid) {
      return {
        valid: false,
        errors: validation.errors,
      }
    }

    const story = validation.data!

    // Create storyboard
    const storyboard = createStoryboardFromStory(story)

    return {
      valid: true,
      data: storyboard,
    }
  } catch (err) {
    return {
      valid: false,
      errors: [(err as Error).message],
    }
  }
}

/**
 * Export storyboard to JSON for Seven's format.
 */
export function exportStoryboard(storyboard: any): string {
  return JSON.stringify(storyboard, null, 2)
}
