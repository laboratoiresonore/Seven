import { sdk, type ModuleTool } from '@engine/modules/sdk';
import { str, optStr, optInt } from '@engine/tools/types';
import { z } from 'zod';

const CharacterCardSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  personality: z.string().optional(),
  scenario: z.string().optional(),
  firstMessage: z.string().optional(),
  version: z.enum(['v2', 'v3']).optional(),
});

type CharacterCard = z.infer<typeof CharacterCardSchema>;

const ScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  characters: z.array(z.string()).optional(),
  settings: z.record(z.unknown()).optional(),
});

type Scenario = z.infer<typeof ScenarioSchema>;

const LorebookSchema = z.object({
  name: z.string(),
  entries: z.array(z.object({
    name: z.string(),
    content: z.string(),
    category: z.string().optional(),
  })),
});

type Lorebook = z.infer<typeof LorebookSchema>;

export default function define(tools: sdk.ToolCollector) {
  tools.add({
    name: 'import_character',
    category: 'whimweaver',
    intent: 'Import a character card from WhimWeaver ST (v2/v3 PNG/JSON)',
    params: {
      path: str('Path to the character file (PNG or JSON)'),
    },
    execute: async (args, ctx) => {
      const result = CharacterCardSchema.safeParse(args);
      if (!result.success) {
        return 'Invalid character card: ' + result.error.message;
      }

      const card = result.data;
      const id = 'char_' + Date.now();
      const filePath = ctx.files.path('char_' + id + '.json');
      
      ctx.files.writeText(filePath, JSON.stringify(card, null, 2));
      
      return 'Character "' + card.name + '" imported with ID: ' + id;
    },
  });

  tools.add({
    name: 'import_scenario',
    category: 'whimweaver',
    intent: 'Import a scenario from WhimWeaver ST',
    params: {
      path: str('Path to the scenario JSON file'),
    },
    execute: async (args, ctx) => {
      const result = ScenarioSchema.safeParse(args);
      if (!result.success) {
        return 'Invalid scenario: ' + result.error.message;
      }

      const scenario = result.data;
      const id = 'scen_' + Date.now();
      const filePath = ctx.files.path('scen_' + id + '.json');
      
      ctx.files.writeText(filePath, JSON.stringify(scenario, null, 2));
      
      return 'Scenario "' + scenario.title + '" imported with ID: ' + id;
    },
  });

  tools.add({
    name: 'import_lorebook',
    category: 'whimweaver',
    intent: 'Import a lorebook from WhimWeaver ST',
    params: {
      path: str('Path to the lorebook JSON file'),
    },
    execute: async (args, ctx) => {
      const result = LorebookSchema.safeParse(args);
      if (!result.success) {
        return 'Invalid lorebook: ' + result.error.message;
      }

      const lorebook = result.data;
      const id = 'lb_' + Date.now();
      const filePath = ctx.files.path('lb_' + id + '.json');
      
      ctx.files.writeText(filePath, JSON.stringify(lorebook, null, 2));
      
      return 'Lorebook "' + lorebook.name + '" imported with ID: ' + id;
    },
  });

  tools.add({
    name: 'list_imported_characters',
    category: 'whimweaver',
    intent: 'List all imported characters',
    execute: async (_args, ctx) => {
      const files = ctx.files.list();
      const characters = files.filter(f => f.startsWith('char_') && f.endsWith('.json'));
      if (characters.length === 0) {
        return 'No imported characters found.';
      }
      return characters.map(f => {
        const content = JSON.parse(ctx.files.readText(ctx.files.path(f)));
        return '- ' + content.name + ' (ID: ' + f.replace(/\.json$/, '') + ')';
      }).join('\n');
    },
  });

  tools.add({
    name: 'list_imported_scenarios',
    category: 'whimweaver',
    intent: 'List all imported scenarios',
    execute: async (_args, ctx) => {
      const files = ctx.files.list();
      const scenarios = files.filter(f => f.startsWith('scen_') && f.endsWith('.json'));
      if (scenarios.length === 0) {
        return 'No imported scenarios found.';
      }
      return scenarios.map(f => {
        const content = JSON.parse(ctx.files.readText(ctx.files.path(f)));
        return '- ' + content.title + ' (ID: ' + f.replace(/\.json$/, '') + ')';
      }).join('\n');
    },
  });

  tools.add({
    name: 'list_imported_lorebooks',
    category: 'whimweaver',
    intent: 'List all imported lorebooks',
    execute: async (_args, ctx) => {
      const files = ctx.files.list();
      const lorebooks = files.filter(f => f.startsWith('lb_') && f.endsWith('.json'));
      if (lorebooks.length === 0) {
        return 'No imported lorebooks found.';
      }
      return lorebooks.map(f => {
        const content = JSON.parse(ctx.files.readText(ctx.files.path(f)));
        return '- ' + content.name + ' (ID: ' + f.replace(/\.json$/, '') + ')';
      }).join('\n');
    },
  });

  tools.add({
    name: 'create_scenario_from_template',
    category: 'whimweaver',
    intent: 'Create a new scenario from a template (collaborative builder)',
    params: {
      template: str('Template name: summer_fest, winter_escape, cyberpunk_heist, medieval_mystery, space_opera, horror_mystery'),
      title: optStr('Custom title for the scenario'),
      characters: optStr('Comma-separated character IDs to include'),
    },
    execute: async (args, ctx) => {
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
      };

      const template = templates[args.template as keyof typeof templates];
      if (!template) {
        return 'Unknown template. Available: ' + Object.keys(templates).join(', ');
      }

      const scenario = {
        id: 'scen_' + Date.now(),
        title: args.title || template.title,
        description: template.description,
        characters: args.characters ? args.characters.split(',').map(function(c) { return c.trim(); }) : [],
        settings: template.settings,
      };

      const filePath = ctx.files.path('scen_' + scenario.id + '.json');
      ctx.files.writeText(filePath, JSON.stringify(scenario, null, 2));

      return 'Scenario "' + scenario.title + '" created from ' + args.template + ' template. ID: ' + scenario.id;
    },
  });

  tools.add({
    name: 'get_scenario_templates',
    category: 'whimweaver',
    intent: 'List available scenario templates',
    execute: async (_args, ctx) => {
      const templates = [
        'summer_fest - Summer festival with music and food',
        'winter_escape - Cozy winter retreat turned mysterious',
        'cyberpunk_heist - High-tech corporate heist in neon city',
        'medieval_mystery - Murder in a castle during royal banquet',
        'space_opera - Interstellar politics and conspiracy',
        'horror_mystery - Isolated manor with something watching',
      ];
      return 'Available templates:\n' + templates.map(function(t) { return '- ' + t; }).join('\n');
    },
  });
}
