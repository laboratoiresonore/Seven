/**
 * Demo pack with 3 characters using Weaver goals Kinds
 * This is an importable pack for Weaver Care system
 */

import { Pack, Character, World, Deck, GoalKind } from './types';

// Goal Kinds for Weaver Care system
export const DEMO_GOAL_KINDS: GoalKind[] = [
  {
    id: 'demo:affiliation',
    label: 'Affiliation',
    description: 'Build and maintain relationships with others',
    categories: ['social'],
    traits: ['empathy', 'collaboration', 'trust'],
    goals: [
      {
        id: 'demo:affil:001',
        label: 'Form a bond',
        description: 'Establish a connection with another character',
        triggers: ['shared_experience', 'vulnerability'],
        validation: ['dialogue_exchanged', 'trust_metric_increase'],
      },
      {
        id: 'demo:affil:002',
        label: 'Resolve conflict',
        description: 'Repair a damaged relationship',
        triggers: ['disagreement', 'betrayal'],
        validation: ['apology_exchanged', 'trust_metric_restore'],
      },
    ],
  },
  {
    id: 'demo:growth',
    label: 'Personal Growth',
    description: 'Develop skills and overcome limitations',
    categories: ['self'],
    traits: ['resilience', 'curiosity', 'discipline'],
    goals: [
      {
        id: 'demo:growth:001',
        label: 'Master a skill',
        description: 'Achieve proficiency in a chosen area',
        triggers: ['practice', 'instruction'],
        validation: ['skill_level_up', 'demonstration'],
      },
      {
        id: 'demo:growth:002',
        label: 'Overcome fear',
        description: 'Face and conquer a phobia or limitation',
        triggers: ['exposure', 'challenge'],
        validation: ['action_taken', 'fear_rating_decrease'],
      },
    ],
  },
  {
    id: 'demo:ambition',
    label: 'Ambition',
    description: 'Pursue goals and achieve success',
    categories: ['achievement'],
    traits: ['determination', 'strategy', 'confidence'],
    goals: [
      {
        id: 'demo:ambit:001',
        label: 'Achieve milestone',
        description: 'Reach a significant goal checkpoint',
        triggers: ['deadline', 'opportunity'],
        validation: ['milestone_reached', 'reward_received'],
      },
      {
        id: 'demo:ambit:002',
        label: 'Build legacy',
        description: 'Create something that outlasts self',
        triggers: ['time_pressure', 'resources_available'],
        validation: ['creation_completed', 'recognition_received'],
      },
    ],
  },
];

// Character data for demo pack
export const DEMO_CHARACTERS: Character[] = [
  {
    id: 'char:001',
    name: 'Elena',
    description: 'A dedicated teacher who believes every student can succeed',
    archetype: 'Mentor',
    age: 34,
    traits: ['patient', 'inspiring', 'organized'],
    backstories: ['Former corporate employee who switched to teaching'],
    relationships: {
      students: 'protective',
      colleagues: 'collaborative',
      family: 'close',
    },
    goals: [
      {
        kindId: 'demo:growth',
        goalId: 'demo:growth:001',
        currentStage: 1,
        progress: 0.6,
        lastUpdated: '2024-01-15',
      },
      {
        kindId: 'demo:affiliation',
        goalId: 'demo:affil:001',
        currentStage: 0,
        progress: 0.2,
        lastUpdated: '2024-01-10',
      },
    ],
    deck: {
      id: 'deck:001',
      name: "Elena's Deck",
      cards: [
        {
          id: 'card:001',
          title: 'Classroom Management',
          type: 'skill',
          content: 'Techniques for maintaining order without raising voice',
          tags: ['teaching', 'discipline', 'communication'],
        },
        {
          id: 'card:002',
          title: 'Student Connection',
          type: 'relationship',
          content: 'Individual check-ins with struggling students',
          tags: ['empathy', 'support', 'monitoring'],
        },
      ],
    },
  },
  {
    id: 'char:002',
    name: 'Marcus',
    description: 'A young entrepreneur building a sustainable tech startup',
    archetype: 'Visionary',
    age: 28,
    traits: ['innovative', 'driven', 'pragmatic'],
    backstories: ['Dropped out of MIT to pursue business idea'],
    relationships: {
      coFounder: 'strategic',
      investors: 'transparent',
      team: 'empowering',
    },
    goals: [
      {
        kindId: 'demo:ambition',
        goalId: 'demo:ambit:001',
        currentStage: 2,
        progress: 0.75,
        lastUpdated: '2024-01-20',
      },
      {
        kindId: 'demo:growth',
        goalId: 'demo:growth:002',
        currentStage: 1,
        progress: 0.4,
        lastUpdated: '2024-01-18',
      },
    ],
    deck: {
      id: 'deck:002',
      name: "Marcus's Deck",
      cards: [
        {
          id: 'card:003',
          title: 'Fundraising Strategy',
          type: 'plan',
          content: 'Seed round targets and investor outreach list',
          tags: ['finance', 'pitch', 'valuation'],
        },
        {
          id: 'card:004',
          title: 'Product Roadmap',
          type: 'plan',
          content: 'Q1-Q3 features with prioritization rationale',
          tags: ['product', 'development', 'timeline'],
        },
      ],
    },
  },
  {
    id: 'char:003',
    name: 'Sarah',
    description: 'A recovering artist finding her voice after burnout',
    archetype: 'Creator',
    age: 31,
    traits: ['sensitive', 'thoughtful', 'persevering'],
    backstories: ['Won early acclaim then vanished from scene'],
    relationships: {
      mentor: 'reverent',
      peers: 'competitive',
      agent: 'businesslike',
    },
    goals: [
      {
        kindId: 'demo:affiliation',
        goalId: 'demo:affil:002',
        currentStage: 0,
        progress: 0.1,
        lastUpdated: '2024-01-12',
      },
      {
        kindId: 'demo:ambition',
        goalId: 'demo:ambit:002',
        currentStage: 0,
        progress: 0.0,
        lastUpdated: '2024-01-22',
      },
    ],
    deck: {
      id: 'deck:003',
      name: "Sarah's Deck",
      cards: [
        {
          id: 'card:005',
          title: 'New Series Concept',
          type: 'creative',
          content: 'Exploration of memory and identity through sculpture',
          tags: ['art', 'concept', 'material'],
        },
        {
          id: 'card:006',
          title: 'Gallery Outreach',
          type: 'plan',
          content: 'Target gallery list and submission timeline',
          tags: ['promotion', 'network', 'exhibition'],
        },
      ],
    },
  },
];

// World data for the pack
export const DEMO_WORLD: World = {
  id: 'world:demo',
  name: 'Contemporary Urban',
  description: 'A modern city setting with diverse neighborhoods and institutions',
  setting: {
    location: 'Metropolis',
    timePeriod: 'Present Day',
    atmosphere: 'Dynamic and challenging',
    rules: {
      magic: false,
      technologyLevel: 'contemporary',
      powerStructure: 'distributed',
    },
  },
  landmarks: [
    {
      id: 'landmark:001',
      name: 'Central Community Center',
      type: 'institution',
      description: 'A hub for educational programs and community events',
    },
    {
      id: 'landmark:002',
      name: 'Innovation Hub',
      type: 'business',
      description: 'Co-working space and startup incubator',
    },
    {
      id: 'landmark:003',
      name: 'Riverside Gallery',
      type: 'venue',
      description: 'Contemporary art space with rotating exhibitions',
    },
  ],
  factions: [
    {
      id: 'faction:001',
      name: 'Community Educators Network',
      ideology: 'equitable access to education',
      influence: 'medium',
    },
    {
      id: 'faction:002',
      name: 'Tech Entrepreneur Alliance',
      ideology: 'innovation-driven progress',
      influence: 'high',
    },
    {
      id: 'faction:003',
      name: 'Artist Collaborative',
      ideology: 'creative expression as social good',
      influence: 'low',
    },
  ],
};

// Deck for the pack (shared deck for all characters)
export const DEMO_DECK: Deck = {
  id: 'pack:demo:deck',
  name: 'Demo Pack Shared Deck',
  description: 'Shared cards for all characters in the demo pack',
  cards: [
    {
      id: 'card:shared:001',
      title: 'Daily Reflection',
      type: 'practice',
      content: 'Write 3 sentences about today\'s experience',
      tags: ['mindfulness', 'growth', 'journal'],
    },
    {
      id: 'card:shared:002',
      title: 'Goal Check-in',
      type: 'review',
      content: 'Assess progress on current goals and adjust',
      tags: ['planning', 'reflection', 'review'],
    },
    {
      id: 'card:shared:003',
      title: 'Relationship Builder',
      type: 'interaction',
      content: 'Reach out to someone you haven\'t connected with lately',
      tags: ['social', 'connection', 'relationship'],
    },
    {
      id: 'card:shared:004',
      title: 'Challenge Card',
      type: 'obstacle',
      content: 'Identify one obstacle and plan your response',
      tags: ['problem-solving', 'resilience', 'planning'],
    },
  ],
};

// Complete pack export structure
export const DEMO_PACK: Pack = {
  version: '1.0.0',
  metadata: {
    name: 'Demo Pack: Goals Kinds',
    description: 'Three characters demonstrating Weaver Care goals system',
    author: 'System Demo',
    created: '2024-01-22',
    updated: '2024-01-22',
  },
  goals: {
    kinds: DEMO_GOAL_KINDS,
  },
  characters: DEMO_CHARACTERS,
  world: DEMO_WORLD,
  deck: DEMO_DECK,
};
