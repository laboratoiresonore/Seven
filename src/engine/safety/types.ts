/** Types for Weaver Care demo pack data */

export interface GoalKind {
  id: string
  label: string
  description: string
  categories: string[]
  traits: string[]
  goals: {
    id: string
    label: string
    description: string
    triggers: string[]
    validation: string[]
  }[]
}

export interface Character {
  id: string
  name: string
  description: string
  archetype: string
  age: number
  traits: string[]
  backstories: string[]
  relationships: Record<string, string>
  goals: {
    kindId: string
    goalId: string
    currentStage: number
    progress: number
    lastUpdated: string
  }[]
  deck?: {
    id: string
    name: string
    cards: DeckCard[]
  }
}

export interface DeckCard {
  id: string
  title: string
  type: string
  content: string
  tags: string[]
}

export interface World {
  id: string
  name: string
  description: string
  setting: {
    location: string
    timePeriod: string
    atmosphere: string
    rules: {
      magic: boolean
      technologyLevel: string
      powerStructure: string
    }
  }
  landmarks: {
    id: string
    name: string
    type: string
    description: string
  }[]
  factions: {
    id: string
    name: string
    ideology: string
    influence: string
  }[]
}

export interface Deck {
  id: string
  name: string
  description: string
  cards: DeckCard[]
}

export interface Pack {
  version: string
  metadata: {
    name: string
    description: string
    author: string
    created: string
    updated: string
  }
  goals: {
    kinds: GoalKind[]
  }
  characters: Character[]
  world: World
  deck: Deck
}
