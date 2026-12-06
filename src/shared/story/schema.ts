import { z } from 'zod'

/**
 * Story data schema for author format (YAML/JSON) for beats, goals, forbidden outcomes.
 * Compatible with Seven's StoryBeat structure in @shared/game/storyboards/types.ts
 */

// Single beat: one page of narration with optional art
export const StoryBeatSchema = z.object({
  id: z.string().describe('Unique identifier for the beat'),
  text: z.string().describe('Narration text for this beat'),
  image: z.string().optional().describe('Optional art/image URL for this beat'),
})

// A complete story with beats, a goal, and forbidden outcomes
export const StorySchema = z.object({
  id: z.string().describe('Story ID (filename-based, kebab-case recommended)'),
  title: z.string().describe('Human-readable title'),
  description: z.string().optional().describe('Story context or summary'),
  goal: z.string().describe('Required outcome to pass this story'),
  forbiddenOutcomes: z.array(z.string()).optional().describe('Outcomes that fail the story'),
  beats: z.array(StoryBeatSchema).describe('Ordered list of beats (narration pages)'),
  tags: z.array(z.string()).optional().describe('Tags for categorization'),
  createdAt: z.string().optional().describe('ISO timestamp of creation'),
  updatedAt: z.string().optional().describe('ISO timestamp of last update'),
})

export type StoryBeat = z.infer<typeof StoryBeatSchema>
export type Story = z.infer<typeof StorySchema>

/**
 * Story collection (multiple stories in one file)
 */
export const StoryCollectionSchema = z.object({
  stories: z.array(StorySchema),
  version: z.string().optional(),
  author: z.string().optional(),
})

export type StoryCollection = z.infer<typeof StoryCollectionSchema>
