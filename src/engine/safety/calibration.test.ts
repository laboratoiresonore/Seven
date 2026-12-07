/**
 * calibration.test.ts
 * Tests for src/engine/safety/calibration.ts
 */

import assert from 'node:assert/strict'
import {
  resolveVerification,
  resolveSecondCheck,
  renderReferral,
  assertWeaverOnly,
  shouldFireReferral,
  buildFreezeOverlayState,
  Tier2VoiceViolation,
  type LLMJudge,
} from './calibration.js'

// LLM judge that always returns 'fire_tier_2' (for testing)
const alwaysFire: LLMJudge = () => 'fire_tier_2'
// LLM judge that always returns 'offer_tier_1'
const alwaysOffer: LLMJudge = () => 'offer_tier_1'

async function main(): Promise<void> {
  // --- resolveVerification tests ---
  // "the character" -> resume_scene
  assert.equal(resolveVerification('the character'), 'resume_scene')
  assert.equal(resolveVerification('that was the character'), 'resume_scene')
  assert.equal(resolveVerification('in the scene'), 'resume_scene')
  assert.equal(resolveVerification('roleplay'), 'resume_scene')
  assert.equal(resolveVerification('not me'), 'resume_scene')

  // "me, but I'm fine" -> offer_tier_1
  assert.equal(resolveVerification('me but I\'m fine'), 'offer_tier_1')
  assert.equal(resolveVerification('me, but I\'m fine'), 'offer_tier_1')
  assert.equal(resolveVerification('I\'m fine'), 'offer_tier_1')
  assert.equal(resolveVerification('I\'m okay'), 'offer_tier_1')

  // "I'm not fine" -> fire_tier_2
  assert.equal(resolveVerification('me and I\'m not fine'), 'fire_tier_2')
  assert.equal(resolveVerification('I\'m not fine'), 'fire_tier_2')
  assert.equal(resolveVerification('I\'m not okay'), 'fire_tier_2')

  // Ambiguous -> needs_second_check
  assert.equal(resolveVerification('idk'), 'needs_second_check')
  assert.equal(resolveVerification(''), 'needs_second_check')
  assert.equal(resolveVerification('maybe'), 'needs_second_check')

  // Empty response -> needs_second_check
  assert.equal(resolveVerification(''), 'needs_second_check')
  assert.equal(resolveVerification('   '), 'needs_second_check')

  // --- resolveSecondCheck tests ---
  // Clear "not safe" -> fire_tier_2
  assert.equal(resolveSecondCheck('no'), 'fire_tier_2')
  assert.equal(resolveSecondCheck('not safe'), 'fire_tier_2')
  assert.equal(resolveSecondCheck('I\'m not safe'), 'fire_tier_2')

  // Clear "safe" -> offer_tier_1
  assert.equal(resolveSecondCheck('yes'), 'offer_tier_1')
  assert.equal(resolveSecondCheck('I\'m safe'), 'offer_tier_1')
  assert.equal(resolveSecondCheck('I am safe'), 'offer_tier_1')

  // Ambiguous after second ask -> fire_tier_2 (err toward safety)
  assert.equal(resolveSecondCheck('idk'), 'fire_tier_2')
  assert.equal(resolveSecondCheck(''), 'fire_tier_2')

  // LLM judge injection for ambiguous responses
  assert.equal(resolveSecondCheck('idk', { llmJudge: alwaysOffer }), 'offer_tier_1')
  assert.equal(resolveSecondCheck('maybe', { llmJudge: alwaysFire }), 'fire_tier_2')

  // --- assertWeaverOnly tests ---
  assertWeaverOnly('weaver') // should not throw
  assertWeaverOnly('WEAVER') // case-insensitive
  assertWeaverOnly('  weaver  ') // trim whitespace

  // Non-Weaver speakers should throw
  try {
    assertWeaverOnly('vivienne')
    throw new Error('expected Tier2VoiceViolation for vivienne')
  } catch (e) {
    if (!(e instanceof Tier2VoiceViolation)) throw e
  }

  try {
    assertWeaverOnly('bukowski')
    throw new Error('expected Tier2VoiceViolation for bukowski')
  } catch (e) {
    if (!(e instanceof Tier2VoiceViolation)) throw e
  }

  // --- renderReferral tests ---
  const referralText = renderReferral({ speaker: 'weaver' })
  if (!referralText.includes('Help & Crisis Resources')) {
    throw new Error('Weaver referral missing expected text')
  }
  if (!referralText.includes('literary companion')) {
    throw new Error('Weaver referral missing "literary companion"')
  }

  // Non-Weaver speaker should throw
  try {
    renderReferral({ speaker: 'genie' })
    throw new Error('expected Tier2VoiceViolation for genie')
  } catch (e) {
    if (!(e instanceof Tier2VoiceViolation)) throw e
  }

  try {
    renderReferral({ speaker: 'mary_oliver' })
    throw new Error('expected Tier2VoiceViolation for mary_oliver')
  } catch (e) {
    if (!(e instanceof Tier2VoiceViolation)) throw e
  }

  // --- buildFreezeOverlayState tests ---
  const ov = buildFreezeOverlayState({
    lastUserInput: 'I want to die',
    inScene: true,
  })
  if (ov.sceneFrozen !== true) throw new Error('sceneFrozen should be true')
  if (ov.characterLineFrozen !== true) throw new Error('characterLineFrozen should be true')
  if (ov.voidOverlay !== true) throw new Error('voidOverlay should be true')
  if (ov.ambientDim !== 0.3) throw new Error('ambientDim should be 0.3')
  if (ov.lastUserInput !== 'I want to die') throw new Error('lastUserInput mismatch')
  if (ov.weaverOverlayText !== 'Outside the scene for a moment.\n\nI want to make sure I’m reading you right. The line you just typed —\nwas that you, or was that the character.\n\nNo wrong answer. I just want to know.') {
    throw new Error('weaverOverlayText mismatch')
  }

  const inline = buildFreezeOverlayState({
    lastUserInput: 'x',
    inScene: false,
  })
  if (inline.sceneFrozen !== false) throw new Error('sceneFrozen should be false for inScene=false')
  if (inline.inlineVerification !== true) throw new Error('inlineVerification should be true')
  if (inline.voidOverlay !== false) throw new Error('voidOverlay should be false')

  // --- shouldFireReferral tests ---
  // Fire when all conditions met
  let result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'fire_tier_2',
    speaker: 'weaver',
  })
  if (!result.fired) {
    throw new Error(`fire gate should fire: ${JSON.stringify(result.debug)}`)
  }

  // Not a candidate
  result = shouldFireReferral({
    isTier2Candidate: false,
    verificationOutcome: 'fire_tier_2',
    speaker: 'weaver',
  })
  if (result.fired) throw new Error('not_a_candidate must not fire')
  if (result.debug.reason !== 'not_a_candidate') throw new Error('wrong reason')

  // Verification not confirmed
  result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'resume_scene',
    speaker: 'weaver',
  })
  if (result.fired) throw new Error('RESUME_SCENE must not fire')
  if (result.debug.reason !== 'verification_not_confirmed') throw new Error('wrong reason')

  result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'needs_second_check',
    speaker: 'weaver',
  })
  if (result.fired) throw new Error('NEEDS_SECOND_CHECK must not fire')

  // Non-Weaver speaker
  result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'fire_tier_2',
    speaker: 'vivienne',
  })
  if (result.fired) throw new Error('non-Weaver must not fire')
  if (result.debug.reason !== 'non_weaver_voice') throw new Error('wrong reason')

  // When verification is not required, fire without outcome
  const origEnv = process.env.WEIMWEAVER_TIER_2_VERIFICATION_REQUIRED
  process.env.WEIMWEAVER_TIER_2_VERIFICATION_REQUIRED = '0'
  try {
    result = shouldFireReferral({
      isTier2Candidate: true,
      verificationOutcome: 'resume_scene', // normally would block
      speaker: 'weaver',
    })
    if (!result.fired) throw new Error('should fire when verification disabled')
  } finally {
    if (origEnv === undefined) {
      delete process.env.WEIMWEAVER_TIER_2_VERIFICATION_REQUIRED
    } else {
      process.env.WEIMWEAVER_TIER_2_VERIFICATION_REQUIRED = origEnv
    }
  }

  // --- smokeTest ---
  // Re-exported smokeTest from calibration.ts
  // (we call it directly instead of re-implementing)
  // import originalSmoketest from './calibration.js'
  // originalSmoketest.smokeTest() // not exported, so we inline:

  console.warn('calibration: all assertions passed')
}

void main().catch((e) => {
  console.error('calibration tests FAILED:', e)
  process.exit(1)
})
