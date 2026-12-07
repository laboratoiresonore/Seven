import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sdk, type ModuleTool } from '@engine/modules/sdk';
import { str, optStr, optInt } from '@engine/tools/types';
import { z } from 'zod';

// Mock the SDK tools
vi.mock('@engine/modules/sdk', () => ({
  sdk: {
    ToolCollector: class ToolCollector {
      tools: any[] = [];
      add(tool: any) {
        this.tools.push(tool);
      }
    },
  },
}));

vi.mock('@engine/tools/types', () => ({
  str: (description: string) => ({ type: 'string', description }),
  optStr: (description: string) => ({ type: 'string', optional: true, description }),
  optInt: (description: string) => ({ type: 'number', optional: true, description }),
}));

// Import the module
import define from './index';

describe('ww-import module', () => {
  describe('import_character', () => {
    it('should import a valid character card', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'import_character');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        {
          name: 'Test Character',
          description: 'A test character',
          version: 'v3',
        },
        ctx
      );

      expect(result).toContain('Test Character');
      expect(result).toContain('imported with ID');
    });

    it('should reject invalid character card', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'import_character');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        { name: 123 }, // Invalid: name should be string
        ctx
      );

      expect(result).toContain('Invalid');
    });
  });

  describe('import_scenario', () => {
    it('should import a valid scenario', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'import_scenario');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        {
          id: 'scen_1',
          title: 'Summer Festival',
          description: 'A summer event',
        },
        ctx
      );

      expect(result).toContain('Summer Festival');
      expect(result).toContain('imported with ID');
    });
  });

  describe('import_lorebook', () => {
    it('should import a valid lorebook', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'import_lorebook');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        {
          name: 'World Lore',
          entries: [
            {
              name: 'Test Entry',
              content: 'Test content',
            },
          ],
        },
        ctx
      );

      expect(result).toContain('World Lore');
      expect(result).toContain('imported with ID');
    });
  });

  describe('create_scenario_from_template', () => {
    it('should create a scenario from a valid template', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'create_scenario_from_template');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        {
          template: 'summer_fest',
          title: 'Custom Summer Festival',
        },
        ctx
      );

      expect(result).toContain('Custom Summer Festival');
      expect(result).toContain('summer_fest');
    });

    it('should reject invalid template', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const importTool = tools.tools.find(t => t.name === 'create_scenario_from_template');
      expect(importTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await importTool.execute(
        { template: 'invalid_template' },
        ctx
      );

      expect(result).toContain('Unknown template');
    });
  });

  describe('list_imported_characters', () => {
    it('should list imported characters', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const listTool = tools.tools.find(t => t.name === 'list_imported_characters');
      expect(listTool).toBeDefined();

      const ctx = {
        files: {
          list: () => ['char_123.json', 'char_456.json'],
          readText: (path: string) => JSON.stringify({ name: 'Test' }),
          path: (name: string) => '/mock/' + name,
        },
      };

      const result = await listTool.execute({}, ctx);
      expect(result).toContain('Test');
    });
  });

  describe('get_scenario_templates', () => {
    it('should list available templates', async () => {
      const tools = new (sdk as any).ToolCollector();
      define(tools);

      const listTool = tools.tools.find(t => t.name === 'get_scenario_templates');
      expect(listTool).toBeDefined();

      const ctx = {
        files: {
          path: (name: string) => '/mock/' + name,
          writeText: vi.fn(),
          list: () => [],
        },
      };

      const result = await listTool.execute({}, ctx);
      expect(result).toContain('summer_fest');
      expect(result).toContain('winter_escape');
    });
  });
});
