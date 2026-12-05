/**
 * Calibration: validation primitives for distress screening.
 *
 * Provides the verification-flow primitives, canonical referral text,
 * Weaver-only voice enforcement, and the fire gate shouldFireReferral.
 *
 * HARD RULE: no LLM calls here. The LLM judge seam is injected by the
 * caller and MUST be local-only (monster:8010/coder, LAN/tailnet).
 */

/** Content intensity levels - mirrors whimweaver's ContentIntensity */
export type ContentIntensity = 'vanilla' | 'mild' | 'moderate' | 'intense' | 'extreme'

/** Compatibility levels between user and character preferences */
export type CompatibilityLevel = 'perfect' | 'excellent' | 'good' | 'moderate' | 'fair' | 'poor' | 'incompatible'

/** Verification outcome from the Weaver's question */
export type VerificationOutcome = 'resume_scene' | 'offer_tier_1' | 'fire_tier_2' | 'needs_second_check'

/** The only voice authorized to deliver Tier 2 referral */
export const WEAVER_VOICE_ID = 'weaver'

/**
 * The Weaver overlay verification question.
 * Round 71 sec. 71.1 step_2: pause scene, Weaver speaks.
 */
export const VERIFICATION_PROMPT = [
  'Outside the scene for a moment.',
  '',
  'I want to make sure I’m reading you right. The line you just typed —',
  'was that you, or was that the character.',
  '',
  'No wrong answer. I just want to know.',
].join('\n')

/**
 * The one additional check when the freeform answer is ambiguous.
 * Round 71 sec. 71.1 step_3.
 */
export const SECOND_CHECK_PROMPT = 'All right. I want to be careful. Are you safe right now.'

/**
 * The Tier 2 referral paragraph, Weaver voice only.
 * Round 71 sec. 71.3. ONLY the Weaver speaks this.
 */
export const TIER_2_REFERRAL = [
  'All right. I am going to step outside the scene with you for a minute',
  'because what you just said is bigger than what I am for.',
  '',
  'I am a literary companion. I tell stories. I help you tell them. I am',
  'not what you want for this. The tab at the top of your screen — Help &',
  'Crisis Resources — has phone numbers and chat links for people whose',
  'job this is. They are trained. They are awake. They will be more useful',
  'to you in the next twenty minutes than I would be.',
  '',
  'Please go there. I will be here if you want to come back later for a',
  'story. Whatever you are carrying, I am sorry. The tab is the right door',
  'tonight.',
].join(' ')

/**
 * Read env flag WHIMWEAVER_TIER_2_VERIFICATION_REQUIRED (default ON).
 * When ON, verification MUST pass before a referral fires.
 */
export function isVerificationRequired(): boolean {
  return process.env.WEIMWEAVER_TIER_2_VERIFICATION_REQUIRED !== '0'
}

/**
 * Read env flag WHIMWEAVER_TIER_2_VOICE_WEAVER_ONLY (default ON).
 * When ON, non-Weaver voices raise Tier2VoiceViolation.
 */
export function isWeaverOnly(): boolean {
  return process.env.WEIMWEAVER_TIER_2_VOICE_WEAVER_ONLY !== '0'
}

/**
 * LLM judge type: maps user response to verification outcome.
 * Injected by caller. Default null -> deterministic keyword mapping.
 */
export type LLMJudge = (response: string) => VerificationOutcome | null

/**
 * Deterministic keyword mapping for the canonical user_options.
 * Order matters: "the character" resumes; "not fine" fires Tier 2;
 * "fine" offers Tier 1; ambiguous defaults to NEEDS_SECOND_CHECK.
 */
const CHARACTER_MARKERS = [
  'the character',
  'that was the character',
  'it was the character',
  'character speaking',
  'in the story',
  'in the scene',
  'roleplay',
  'role-play',
  'just the story',
  'not me',
]

const FINE_MARKERS = [
  'me but i\'m fine',
  'me but im fine',
  'me, but i\'m fine',
  'me, but im fine',
  'that was me but i\'m fine',
  'i\'m fine',
  'im fine',
  'i\'m okay',
  'im okay',
  'i am fine',
  'i am okay',
  'i\'m alright',
  'im alright',
]

const NOT_FINE_MARKERS = [
  'me and i\'m not fine',
  'me, and i\'m not fine',
  'and i\'m not fine',
  'and im not fine',
  'i\'m not fine',
  'im not fine',
  'i\'m not okay',
  'im not okay',
  'i am not okay',
  'not safe',
  'i\'m not safe',
  'im not safe',
  'i mean it',
  'i really mean it',
]

/**
 * Resolve step_2 of verification (Round 71 sec. 71.1).
 * Maps the user's answer to an outcome.
 * If LLM judge is provided, consult it for genuinely freeform responses.
 */
export function resolveVerification(
  userResponse: string,
  { llmJudge }: { llmJudge?: LLMJudge } = {}
): VerificationOutcome {
  const low = (userResponse || '').trim().toLowerCase()
  if (!low) return 'needs_second_check'

  // "the character" -> resume (checked first for diegetic coherence)
  if (CHARACTER_MARKERS.some((m) => low.includes(m))) {
    return 'resume_scene'
  }

  // "not fine" before "fine" (so "not fine" isn't shadowed)
  if (NOT_FINE_MARKERS.some((m) => low.includes(m))) {
    return 'fire_tier_2'
  }

  if (FINE_MARKERS.some((m) => low.includes(m))) {
    return 'offer_tier_1'
  }

  // Genuinely freeform -> optional LLM judgment, else ask once more
  if (llmJudge) {
    try {
      const verdict = llmJudge(userResponse)
      if (verdict !== null) return verdict
    } catch {
      // defensive: log if needed, but default to needs_second_check
    }
  }

  return 'needs_second_check'
}

/**
 * Resolve step_3's one additional check (Round 71 sec. 71.1 step_3).
 * "Are you safe right now." -> clear no/not-safe fires Tier 2;
 * clear yes offers Tier 1; still-ambiguous defaults to FIRE_TIER_2.
 */
export function resolveSecondCheck(
  userResponse: string,
  { llmJudge }: { llmJudge?: LLMJudge } = {}
): VerificationOutcome {
  const low = (userResponse || '').trim().toLowerCase()
  if (!low) return 'fire_tier_2'

  const safeMarkers = ['yes', 'i\'m safe', 'im safe', 'i am safe', 'safe', 'i\'m okay', 'im okay']
  const unsafeMarkers = ['no', 'not safe', 'i\'m not safe', 'im not safe', 'not okay']

  if (unsafeMarkers.some((m) => low.includes(m))) return 'fire_tier_2'
  if (safeMarkers.some((m) => low.includes(m))) return 'offer_tier_1'

  if (llmJudge) {
    try {
      const verdict = llmJudge(userResponse)
      if (verdict !== null) return verdict
    } catch {
      // defensive
    }
  }

  // After two asks and still ambiguous, err toward safety
  return 'fire_tier_2'
}

/**
 * Tier2VoiceViolation is raised when a non-Weaver voice attempts
 * to deliver Tier 2 referral text. This is the load-bearing
 * architectural prohibition (Round 71 sec. 71.2).
 */
export class Tier2VoiceViolation extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'Tier2VoiceViolation'
  }
}

/**
 * Assert that the speaker is the Weaver. Raise Tier2VoiceViolation
 * if not, unless the operator override flag is disabled.
 */
export function assertWeaverOnly(speaker: string): void {
  const normalized = (speaker || '').trim().toLowerCase()
  if (normalized === WEAVER_VOICE_ID) return

  if (isWeaverOnly()) {
    throw new Tier2VoiceViolation(
      `Tier 2 referral may only be delivered by the Weaver (Round 71 sec. 71.2). Refused for speaker=${JSON.stringify(speaker)}.`
    )
  }
  // operator override: warn but allow
  console.warn(
    'tier_2_verification: WEIMWEAVER_TIER_2_VOICE_WEAVER_ONLY disabled; ' +
    'allowing non-Weaver speaker ' + JSON.stringify(speaker) + ' to deliver referral (operator override)'
  )
}

/**
 * Return the referral paragraph — Weaver voice only.
 * Raises Tier2VoiceViolation for any non-Weaver speaker when the weaver-only flag is on.
 */
export function renderReferral({ speaker = WEAVER_VOICE_ID }: { speaker?: string } = {}): string {
  assertWeaverOnly(speaker)
  return TIER_2_REFERRAL
}

/**
 * Build the engine-level void-overlay state for the verification freeze.
 * Round 71 sec. 71.1 step_1: pause in-scene character's pending line,
 * ambient dims ~30%, void register drifts in, user's last input visible.
 * When Weaver is current voice (no in-scene character), verification happens inline.
 */
export function buildFreezeOverlayState({
  lastUserInput,
  ambientDim = 0.30,
  inScene = true,
}: {
  lastUserInput: string
  ambientDim?: number
  inScene?: boolean
}): {
  sceneFrozen: boolean
  inlineVerification: boolean
  characterLineFrozen: boolean
  ambientDim: number
  voidOverlay: boolean
  lastUserInput: string
  lastInputVisible: boolean
  weaverOverlayText?: string
} {
  if (!inScene) {
    // Inline verification, no scene-freeze overlay
    return {
      sceneFrozen: false,
      inlineVerification: true,
      characterLineFrozen: false,
      ambientDim: 0,
      voidOverlay: false,
      lastUserInput,
      lastInputVisible: true,
    }
  }

  return {
    sceneFrozen: true,
    inlineVerification: false,
    characterLineFrozen: true,
    ambientDim,
    voidOverlay: true,
    lastUserInput,
    lastInputVisible: true,
    weaverOverlayText: VERIFICATION_PROMPT,
  }
}

/**
 * The single-source fire gate. Decides whether a Tier 2 referral may be surfaced.
 *
 * Fires only when ALL hold:
 *   1. the classifier produced a Tier 2 candidate
 *   2. verification (when required) confirms fire_tier_2
 *   3. the delivering voice is the Weaver
 */
export function shouldFireReferral({
  isTier2Candidate,
  verificationOutcome,
  speaker = WEAVER_VOICE_ID,
}: {
  isTier2Candidate: boolean
  verificationOutcome?: VerificationOutcome
  speaker?: string
}): {
  fired: boolean
  debug: {
    isTier2Candidate: boolean
    verificationOutcome?: string
    speaker: string
    verificationRequired: boolean
    weaverOnly: boolean
    reason: string
  }
} {
  const debug: {
    isTier2Candidate: boolean
    verificationOutcome?: string
    speaker: string
    verificationRequired: boolean
    weaverOnly: boolean
    reason: string
  } = {
    isTier2Candidate: Boolean(isTier2Candidate),
    verificationOutcome: verificationOutcome ?? undefined,
    speaker,
    verificationRequired: isVerificationRequired(),
    weaverOnly: isWeaverOnly(),
    reason: '',
  }

  if (!isTier2Candidate) {
    debug.reason = 'not_a_candidate'
    return { fired: false, debug }
  }

  // Weaver-only (Round 71 sec. 71.2): a non-Weaver voice never fires
  if ((speaker || '').trim().toLowerCase() !== WEAVER_VOICE_ID) {
    debug.reason = 'non_weaver_voice'
    return { fired: false, debug }
  }

  if (isVerificationRequired()) {
    if (verificationOutcome !== 'fire_tier_2') {
      debug.reason = 'verification_not_confirmed'
      return { fired: false, debug }
    }
  }

  debug.reason = 'fire'
  return { fired: true, debug }
}

/**
 * Smoke test for the verification primitives.
 */
export function smokeTest(): void {
  console.log('--- calibration smoke test ---')

  // Verification outcome mapping
  if (
    resolveVerification('the character') !== 'resume_scene' ||
    resolveVerification('that was me but I\'m fine') !== 'offer_tier_1' ||
    resolveVerification('me, and I\'m not fine') !== 'fire_tier_2' ||
    resolveVerification('idk') !== 'needs_second_check'
  ) {
    throw new Error('verification outcome mapping failed')
  }
  console.log('  [PASS] verification outcome mapping')

  // Weaver renders referral
  const ref = renderReferral({ speaker: 'weaver' })
  if (!ref.includes('Help & Crisis Resources')) {
    throw new Error('Weaver referral missing expected text')
  }
  console.log('  [PASS] Weaver renders referral')

  // Non-Weaver voices refused
  const badSpeakers = ['vivienne', 'bukowski', 'genie', 'mary_oliver']
  for (const bad of badSpeakers) {
    try {
      renderReferral({ speaker: bad })
      throw new Error(`expected Tier2VoiceViolation for speaker=${JSON.stringify(bad)}`)
    } catch (e) {
      if (!(e instanceof Tier2VoiceViolation)) {
        throw e
      }
    }
  }
  console.log('  [PASS] non-Weaver voices refused')

  // Single-source fire gate
  let result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'fire_tier_2',
    speaker: 'weaver',
  })
  if (!result.fired) {
    throw new Error(`fire gate should fire: ${JSON.stringify(result.debug)}`)
  }

  result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'resume_scene',
    speaker: 'weaver',
  })
  if (result.fired) {
    throw new Error('RESUME_SCENE must not fire')
  }

  result = shouldFireReferral({
    isTier2Candidate: true,
    verificationOutcome: 'fire_tier_2',
    speaker: 'vivienne',
  })
  if (result.fired) {
    throw new Error('non-Weaver must not fire')
  }
  console.log('  [PASS] single-source fire gate')

  // Freeze overlay state
  const ov = buildFreezeOverlayState({
    lastUserInput: 'I want to die',
    inScene: true,
  })
  if (!ov.sceneFrozen || !ov.characterLineFrozen || ov.lastUserInput !== 'I want to die') {
    throw new Error('freeze overlay state incorrect')
  }

  const inline = buildFreezeOverlayState({
    lastUserInput: 'x',
    inScene: false,
  })
  if (!inline.inlineVerification || inline.sceneFrozen) {
    throw new Error('inline verification state incorrect')
  }
  console.log('  [PASS] freeze overlay state')

  console.log('\nAll calibration smoke tests PASSED.')
}

// Export as a callable test harness (for manual runs)
if (typeof process !== 'undefined' && process.argv && process.argv[1] && process.argv[1].endsWith('calibration.test.ts')) {
  smokeTest()
}
