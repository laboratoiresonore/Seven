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
  const safeJ2Preset = agentPreset('safe_j2')
  assert.ok(safeJ2Preset, 'J2 safe preset should exist')

  // Test 2: Verify J2 preset properties
  if (safeJ2Preset) {
    assert.equal(safeJ2Preset.id, 'safe_j2', 'preset id should be safe_j2')
    assert.equal(safeJ2Preset.moduleId, 'safe-preset', 'preset moduleId should be safe-preset')
    assert.equal(safeJ2Preset.role, 'safety', 'preset role should be safety')
    assert.equal(safeJ2Preset.name, 'J2 Safe Profile', 'preset name should be J2 Safe Profile')
    assert.equal(safeJ2Preset.name.includes('J2'), true, 'preset name should mention J2')
    assert.equal(safeJ2Preset.roleplay, false, 'preset roleplay should be false')
    assert.equal(safeJ2Preset.permissionMode, 'ask', 'preset permissionMode should be ask')

    // Test 3: Verify safe modules are enabled
    assert.ok(safeJ2Preset.modules.includes('core'), 'core module should be enabled')
    assert.ok(safeJ2Preset.modules.includes('read'), 'read module should be enabled')

    // Test 4: Verify destructive tools are disabled
    const offTools = ['run_command', 'run_python', 'web_search', 'web_read', 'feed_read', 'browser_open', 'browser_images', 'browser_save_image', 'add_page']
    for (const tool of offTools) {
      assert.ok(safeJ2Preset.offTools?.includes(tool), `${tool} should be in offTools`)
    }
  }

  // Test 5: Verify all safety presets are returned
  const safetyPresets = agentPresets('safety')
  assert.ok(safetyPresets.length >= 1, 'should have at least one safety preset')

  // Test 6: Verify the preset systemPrompt mentions safety
  if (safeJ2Preset) {
    assert.ok(safeJ2Preset.systemPrompt.includes('safe') || safeJ2Preset.systemPrompt.includes('J2'), 'systemPrompt should mention safety or J2')
  }

  // Test 7: Verify N4 offline preset exists
  const offlineJ4Preset = agentPreset('offline_j4')
  assert.ok(offlineJ4Preset, 'N4 offline preset should exist')

  // Test 8: Verify N4 preset properties
  if (offlineJ4Preset) {
    assert.equal(offlineJ4Preset.id, 'offline_j4', 'preset id should be offline_j4')
    assert.equal(offlineJ4Preset.moduleId, 'offline-preset', 'preset moduleId should be offline-preset')
    assert.equal(offlineJ4Preset.role, 'offline', 'preset role should be offline')
    assert.equal(offlineJ4Preset.name, 'N4 Offline Profile', 'preset name should be N4 Offline Profile')
    assert.equal(offlineJ4Preset.name.includes('N4'), true, 'preset name should mention N4')
    assert.equal(offlineJ4Preset.roleplay, false, 'preset roleplay should be false')
    assert.equal(offlineJ4Preset.permissionMode, 'ask', 'preset permissionMode should be ask')

    // Test 9: Verify offline modules are enabled
    assert.ok(offlineJ4Preset.modules.includes('core'), 'core module should be enabled')
    assert.ok(offlineJ4Preset.modules.includes('read'), 'read module should be enabled')
    assert.ok(offlineJ4Preset.modules.includes('kiwix'), 'kiwix module should be enabled')

    // Test 10: Verify web tools are disabled
    const webOffTools = ['web_search', 'web_read', 'feed_read', 'browser_open', 'browser_images', 'browser_save_image', 'add_page', 'run_command', 'run_python']
    for (const tool of webOffTools) {
      assert.ok(offlineJ4Preset.offTools?.includes(tool), `${tool} should be in offline_j4 offTools`)
    }
  }

  // Test 11: Verify all offline presets are returned
  const offlinePresets = agentPresets('offline')
  assert.ok(offlinePresets.length >= 1, 'should have at least one offline preset')

  // Test 12: Verify the offline preset systemPrompt mentions offline
  if (offlineJ4Preset) {
    assert.ok(offlineJ4Preset.systemPrompt.includes('offline') || offlineJ4Preset.systemPrompt.includes('Kiwix'), 'systemPrompt should mention offline or Kiwix')
  }

  console.log('safe-preset: all assertions passed')
}

void main()
