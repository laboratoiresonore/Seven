import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { z } from 'zod'
import { str } from '../../engine/tools/types'

const CharacterCardSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  personality: z.string().optional(),
  scenario: z.string().optional(),
  firstMessage: z.string().optional(),
  version: z.enum(['v2', 'v3']).optional(),
})

const ScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  characters: z.array(z.string()).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
})

const LorebookSchema = z.object({
  name: z.string(),
  entries: z.array(z.object({
    name: z.string(),
    content: z.string(),
    category: z.string().optional(),
  })),
})

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: { add(tool: ToolDef): void }): void {
      tools.add({
        name: 'import_character',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'Import a character card from WhimWeaver ST (v2/v3 PNG/JSON)',
        params: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the character file (PNG or JSON)' },
          },
          required: ['path'],
        },
        execute: async (params) => {
          const filePath = str(params, 'path')
          const content = this.files.readText(filePath)
          const data = JSON.parse(content)
          const result = CharacterCardSchema.safeParse(data)
          if (!result.success) {
            throw new sdk.ToolError('Invalid character card: ' + result.error.message)
          }

          const card = result.data
          const id = 'char_' + Date.now()
          const destPath = this.files.path('char_' + id + '.json')
          this.files.writeText(destPath, JSON.stringify(card, null, 2))

          return 'Character "' + card.name + '" imported with ID: ' + id
        },
      })

      tools.add({
        name: 'import_scenario',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'Import a scenario from WhimWeaver ST',
        params: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the scenario JSON file' },
          },
          required: ['path'],
        },
        execute: async (params) => {
          const filePath = str(params, 'path')
          const content = this.files.readText(filePath)
          const data = JSON.parse(content)
          const result = ScenarioSchema.safeParse(data)
          if (!result.success) {
            throw new sdk.ToolError('Invalid scenario: ' + result.error.message)
          }

          const scenario = result.data
          const id = 'scen_' + Date.now()
          const destPath = this.files.path('scen_' + id + '.json')
          this.files.writeText(destPath, JSON.stringify(scenario, null, 2))

          return 'Scenario "' + scenario.title + '" imported with ID: ' + id
        },
      })

      tools.add({
        name: 'import_lorebook',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'Import a lorebook from WhimWeaver ST',
        params: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the lorebook JSON file' },
          },
          required: ['path'],
        },
        execute: async (params) => {
          const filePath = str(params, 'path')
          const content = this.files.readText(filePath)
          const data = JSON.parse(content)
          const result = LorebookSchema.safeParse(data)
          if (!result.success) {
            throw new sdk.ToolError('Invalid lorebook: ' + result.error.message)
          }

          const lorebook = result.data
          const id = 'lb_' + Date.now()
          const destPath = this.files.path('lb_' + id + '.json')
          this.files.writeText(destPath, JSON.stringify(lorebook, null, 2))

          return 'Lorebook "' + lorebook.name + '" imported with ID: ' + id
        },
      })

      tools.add({
        name: 'list_imported_characters',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'List all imported characters',
        execute: async (params) => {
          const files = this.files.list()
          const characters = files.filter(f => f.startsWith('char_') && f.endsWith('.json'))
          if (characters.length === 0) {
            return 'No imported characters found.'
          }
          return characters.map(f => {
            const content = JSON.parse(this.files.readText(this.files.path(f)))
            return '- ' + content.name + ' (ID: ' + f.replace(/\.json$/, '') + ')'
          }).join('\n')
        },
      })

      tools.add({
        name: 'list_imported_scenarios',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'List all imported scenarios',
        execute: async (params) => {
          const files = this.files.list()
          const scenarios = files.filter(f => f.startsWith('scen_') && f.endsWith('.json'))
          if (scenarios.length === 0) {
            return 'No imported scenarios found.'
          }
          return scenarios.map(f => {
            const content = JSON.parse(this.files.readText(this.files.path(f)))
            return '- ' + content.title + ' (ID: ' + f.replace(/\.json$/, '') + ')'
          }).join('\n')
        },
      })

      tools.add({
        name: 'list_imported_lorebooks',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'List all imported lorebooks',
        execute: async (params) => {
          const files = this.files.list()
          const lorebooks = files.filter(f => f.startsWith('lb_') && f.endsWith('.json'))
          if (lorebooks.length === 0) {
            return 'No imported lorebooks found.'
          }
          return lorebooks.map(f => {
            const content = JSON.parse(this.files.readText(this.files.path(f)))
            return '- ' + content.name + ' (ID: ' + f.replace(/\.json$/, '') + ')'
          }).join('\n')
        },
      })

      tools.add({
        name: 'create_scenario_from_template',
        group: 'whimweaver',
        needsWorkspace: true,
        description: 'Create a new scenario from a template (collaborative builder)',
        params: {
          type: 'object',
          properties: {
            template: { type: 'string', description: 'Template name: summer_fest, winter_escape, cyberpunk_heist, medieval_mystery, space_opera, horror_mystery' },
            title: { type: 'string', description: 'Custom title for the scenario' },
            characters: { type: 'string', description: 'Comma-separated character IDs to include' },
          },
          required: ['template'],
        },
        execute: async (params) => {
          const templates = {
            summer_fest: {
              title: 'Summer Festival',
              description: 'A lively summer festival with music, food, and unexpected events.',
              characters: [],
              settings: { location: 'Town Square', time: 'Summer afternoon' },
            },
            winter_escape: {
              title: 'Winter Escape',
              description: 'A cozy winter retreat turned mysterious when a blizzard traps the guests.',
              characters: [],
              settings: { location: 'Mountain Cabin', time: 'Winter evening' },
            },
            cyberpunk_heist: {
              title: 'Cyberpunk Heist',
              description: 'A high-tech corporate heist in a neon-lit city.',
              characters: [],
              settings: { location: 'Corporate HQ', time: 'Night' },
            },
            medieval_mystery: {
              title: 'Medieval Mystery',
              description: 'A murder in a castle during a royal banquet.',
              characters: [],
              settings: { location: 'Castle Hall', time: 'Medieval era' },
            },
            space_opera: {
              title: 'Space Opera',
              description: 'Interstellar politics and conspiracy aboard a luxury liner.',
              characters: [],
              settings: { location: 'Starship Bridge', time: 'Future' },
            },
            horror_mystery: {
              title: 'Horror Mystery',
              description: 'A creepy isolated manor where something is watching.',
              characters: [],
              settings: { location: 'Isolated Manor', time: 'Midnight' },
            },
          }

          const templateName = str(params, 'template')
          const template = templates[templateName as keyof typeof templates]
          if (!template) {
            throw new sdk.ToolError('Unknown template. Available: ' + Object.keys(templates).join(', '))
          }

          const scenario = {
            id: 'scen_' + Date.now(),
            title: (params.title as string) || template.title,
            description: template.description,
            characters: params.characters ? (params.characters as string).split(',').map(c => c.trim()) : [],
            settings: template.settings,
          }

          const destPath = this.files.path('scen_' + scenario.id + '.json')
          this.files.writeText(destPath, JSON.stringify(scenario, null, 2))

          return 'Scenario "' + scenario.title + '" created from ' + templateName + ' template. ID: ' + scenario.id
        },
      })

      tools.add({
        name: 'get_scenario_templates',
        group: 'whimweaver',
        needsWorkspace: false,
        description: 'List available scenario templates',
        execute: async (params) => {
          const templates = [
            'summer_fest - Summer festival with music and food',
            'winter_escape - Cozy winter retreat turned mysterious',
            'cyberpunk_heist - High-tech corporate heist in neon city',
            'medieval_mystery - Murder in a castle during royal banquet',
            'space_opera - Interstellar politics and conspiracy',
            'horror_mystery - Isolated manor with something watching',
          ]
          return 'Available templates:\n' + templates.map(t => '- ' + t).join('\n')
        },
      })
    }
  }

export default factory
