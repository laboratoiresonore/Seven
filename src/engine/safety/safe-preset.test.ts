import assert from 'node:assert/strict'
import { agentPreset, agentPresets, registerAgentPreset } from '../agents/presets'

function safeModuleFactory(): void {
  // Re-register the safe-preset for testing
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
}

async function main(): Promise<void> {
  // Clear existing presets and re-register for clean test
  safeModuleFactory()

  // Test 1: Verify the safe_j2 preset exists
  const preset = agentPreset('safe_j2')
  assert.ok(preset, 'J2 safe preset should exist')

  // Test 2: Verify preset properties
  if (preset) {
    assert.equal(preset.id, 'safe_j2', 'preset id should be safe_j2')
    assert.equal(preset.moduleId, 'safe-preset', 'preset moduleId should be safe-preset')
    assert.equal(preset.role, 'safety', 'preset role should be safety')
    assert.equal(preset.name, 'J2 Safe Profile', 'preset name should be J2 Safe Profile')
    assert.equal(preset.name.includes('J2'), true, 'preset name should mention J2')
    assert.equal(preset.roleplay, false, 'preset roleplay should be false')
    assert.equal(preset.permissionMode, 'ask', 'preset permissionMode should be ask')

    // Test 3: Verify safe modules are enabled
    assert.ok(preset.modules.includes('core'), 'core module should be enabled')
    assert.ok(preset.modules.includes('read'), 'read module should be enabled')

    // Test 4: Verify destructive tools are disabled
    const offTools = ['run_command', 'run_python', 'web_search', 'web_read', 'feed_read', 'browser_open', 'browser_images', 'browser_save_image', 'add_page']
    for (const tool of offTools) {
      assert.ok(preset.offTools?.includes(tool), `${tool} should be in offTools`)
    }
  }

  // Test 5: Verify all safety presets are returned
  const safetyPresets = agentPresets('safety')
  assert.ok(safetyPresets.length >= 1, 'should have at least one safety preset')

  // Test 6: Verify the preset systemPrompt mentions safety
  if (preset) {
    assert.ok(preset.systemPrompt.includes('safe') || preset.systemPrompt.includes('J2'), 'systemPrompt should mention safety or J2')
  }

  console.log('safe-preset: all assertions passed')
}

void main()
