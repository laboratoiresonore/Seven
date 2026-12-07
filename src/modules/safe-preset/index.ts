import { registerAgentPreset } from '../../engine/agents/presets'

registerAgentPreset({
  id: 'safe_j2',
  moduleId: 'safe-preset',
  role: 'safety',
  name: 'J2 Safe Profile',
  description: 'Safe agent preset with destructive tools disabled by default. Uses Tier 2 weaverCare for local-only distress gate.',
  systemPrompt: 'You are a safe agent with destructive tools disabled. You follow the J2 safe-profile preset which prevents command execution, web searches, and file edits by default.',
  modules: ['core', 'read'],
  offTools: ['run_command', 'run_python', 'web_search', 'web_read', 'feed_read', 'browser_open', 'browser_images', 'browser_save_image', 'add_page'],
  permissionMode: 'ask',
  roleplay: false
})

// No module.json: this is a side-effect-only registration, not a tool module. builtins.ts globs every
// modules/*/index.ts with `import: 'default'`, so the production (Rollup) build needs a default export;
// the loader skips it (no manifest, not a function).
export default null
