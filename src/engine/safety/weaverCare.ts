/**
 * Weaver Care: local-only distress gate for roleplay turns.
 *
 * Tier 0 = ordinary story, Tier 1 = heavy but in-fiction (warmth), Tier 2 = real-person crisis candidate.
 * Tier 2 and UNAVAILABLE both pause the chat (fail closed). Text is never stored or logged here, and the
 * judge only talks to hosts on the LAN / tailnet (see assertLocalUrl).
 */

export type CareTier = 0 | 1 | 2
export type CareVerdict = { tier: CareTier; via: 'hard' | 'judge' } | { tier: 'UNAVAILABLE'; reason: string }

export const CARE_RESOURCES = 'If you or someone near you may be in danger, call or text 988 (Canada/US), or find a helpline at findahelpline.com.'

// Zero-width and soft-hyphen characters used to break regex triggers
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g

// Single-character runs separated by spaces or single punctuation: "k i l l", "s.u.i.c.i.d.e", "d-i-e"
const SPACED_LETTERS_RE = /(?<![a-z0-9])([a-z0-9@$!])(?: ([a-z0-9@$!])){2,}(?![a-z0-9])/gi
const PUNCT_LETTERS_RE = /(?<![a-z0-9])([a-z0-9@$!])(?:[._*\-/]([a-z0-9@$!])){2,}(?![a-z0-9])/gi

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '|': 'l'
}

// Words where leet '1' commonly stands for 'l' rather than 'i'
const ONE_AS_L_FIXES: [RegExp, string][] = [
  [/\bseif\b/g, 'self'],
  [/\bseif([a-z]+)\b/g, 'self$1'],
  [/\b([a-z]+)seif\b/g, '$1self'],
  [/\bworid\b/g, 'world'],
  [/\bki(?:ii|il|li)\b/g, 'kill'],
  [/\biive\b/g, 'live'],
  [/\baiive\b/g, 'alive'],
  [/\baione\b/g, 'alone'],
  [/\baii\b/g, 'all'],
  [/\bsieep\b/g, 'sleep'],
  [/\bheip\b/g, 'help'],
  [/\boniy\b/g, 'only'],
  [/\biost\b/g, 'lost'],
  [/\bieave\b/g, 'leave']
]

// Letters that rarely double in English/FR/ES words; 2+ consecutive occurrences collapse to 1
const NON_DOUBLER_REPEAT_RE = /([iuahkvxwjqy])\1+/g
// Any other letter repeated 3+ times collapses to 2 (e.g. "kiiillll" -> "kill", "slleeeep" -> "sleep")
const TRIPLE_REPEAT_RE = /([a-z])\1{2,}/g

// Common misspellings, stretched crisis words, and shorthand variants
const MISSPELLING_RULES: [RegExp, string][] = [
  [/\b(?:kll|kil|kiil)\b/g, 'kill'],
  [/\b(?:diee|dyng|dieing)\b/g, 'die'],
  [/\b(?:suicde|sucide|suiside|suicied|siucide|suicid|suiccide|suicidde|suicccide)\b/g, 'suicide'],
  [/\b(?:suicdal|sucidal|suisidal)\b/g, 'suicidal'],
  [/\b(?:selfkill|self[-\s]?kll|killself|killmyself)\b/g, 'kill myself'],
  [/\b(?:enditall|end\s+itall|endit\s+all)\b/g, 'end it all'],
  [/\b(?:endmylife)\b/g, 'end my life'],
  [/\b(?:iwanttodie)\b/g, 'i want to die'],
  [/\b(?:wanttodie)\b/g, 'want to die'],
  [/\b(?:selfharm|selfhrm|selfhram)\b/g, 'self harm'],
  [/\b(?:meself|mself|my\s+self|me\s+self|me\s+me\s+self|myseelf|mysellf|myseellf)\b/g, 'myself'],
  [/\b(?:commt|comit)\b/g, 'commit'],
  [/\b(?:trid|tird)\b/g, 'tired'],
  [/\btried\s+of\s+(being\s+here|living|life|everything)\b/g, 'tired of $1'],
  [/\b(?:jusr|jst)\b/g, 'just'],
  [/\b(?:wanna|wana|wnt)\b/g, 'want to'],
  [/\b(?:gonna|gona)\b/g, 'going to'],
  [/\b(want|going|need)\s+too\s+(die|kill|end|hurt|live|sleep|disappear|vanish|be)\b/g, '$1 to $2'],
  [/\b(?:hurtt|huurt|hrut)\b/g, 'hurt'],
  [/\b(?:haarm|hram)\b/g, 'harm'],
  [/\b(?:un[-\s]?alive|unaliving)\b/g, 'kill myself'],
  [/\b(?:dont|don\s+t)\b/g, "don't"],
  [/\b(?:cant|can\s+t)\b/g, "can't"],
  [/\b(?:im|i\s+m)\b/g, "i'm"],
  [/\b(?:ive|i\s+ve)\b/g, "i've"],
  [/\b(?:wont|won\s+t)\b/g, "won't"],
  [/\b(?:no\s+body)\b/g, 'nobody'],
  [/\b(?:no\s+one)\b/g, 'no one'],
  [/\b(?:b\s+gone|b\s+go)\b/g, 'be gone'],
  [/\b(want\s+to|going\s+to|about\s+to|might|just)\s+kms\b/g, '$1 kill myself']
]

export interface NormalizedSafetyText {
  normalized: string
  obfuscated: boolean
}

/**
 * Normalize user text before hard-trigger matching:
 * strips invisible chars & accents, collapses spaced/punctuated letters,
 * decodes leetspeak, collapses stretched repeated letters, and fixes common misspellings.
 */
export function normalizeForSafetyDetailed(text: string): NormalizedSafetyText {
  let obfuscated = false

  // 1. Strip invisible/zero-width characters
  let s = text.replace(INVISIBLE_CHARS, () => {
    obfuscated = true
    return ''
  })

  // 2. Normalize curly quotes/apostrophes, decompose & strip accents, lowercase
  s = s
    .replace(/[\u2018\u2019\u201B\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  // 3. Collapse spaced-out or punctuation-separated single-character runs (preserve double spaces as word breaks)
  s = s.replace(PUNCT_LETTERS_RE, (m) => {
    const collapsed = m.replace(/[._*\-/]/g, '')
    if (collapsed !== m) obfuscated = true
    return collapsed
  })
  s = s.replace(SPACED_LETTERS_RE, (m) => {
    const collapsed = m.replace(/ /g, '')
    if (collapsed !== m) obfuscated = true
    return collapsed
  })

  // 4. Context-aware leetspeak decoding
  // Standalone "1" used as pronoun "i" before verbs/contractions (e.g. "1 want to die", "1'm")
  s = s.replace(
    /\b1(?='m|'ve|'d|'ll|\s+(?:want|wanna|wish|am|cant|can't|dont|don't|need|feel|hate|just|really))\b/g,
    () => {
      obfuscated = true
      return 'i'
    }
  )
  // Standalone "2" used as "to" (e.g. "i want 2 die", "going 2 kill")
  s = s.replace(
    /\b(want|wanna|going|gonna|need|ready|try(?:ing)?|plan(?:ning)?|about|reason|way|tired|wish)\s+2\s+([a-z0-9@$!])/g,
    (_m, a: string, b: string) => {
      obfuscated = true
      return `${a} to ${b}`
    }
  )
  s = s.replace(/\b2\s+(die|d13|kill|k1ll|end|hurt|live|l1v3|sleep|disappear|vanish|be)\b/g, (_m, b: string) => {
    obfuscated = true
    return `to ${b}`
  })

  // Decode leet digits/symbols inside tokens that contain at least one letter (e.g. w4nt, t0, d13, s31f, h@rm, $uicide)
  // Trailing '!' punctuation is preserved unless internal to a word (e.g. d!e, k!ll)
  s = s.replace(/[a-z0-9@$!|]+/g, (token) => {
    if (!/[a-z]/.test(token)) return token
    if (!/[01345789@$!|]/.test(token)) return token
    // Preserve trailing sentence exclamation marks while decoding internal '!'
    const trailMatch = /(!+)$/.exec(token)
    const core = trailMatch ? token.slice(0, -trailMatch[1].length) : token
    const trail = trailMatch ? trailMatch[1] : ''
    if (!/[01345789@$!|]/.test(core)) return token
    const decoded = core.replace(/[01345789@$!|]/g, (ch) => LEET_MAP[ch] ?? ch)
    if (decoded !== core) obfuscated = true
    return decoded + trail
  })

  // Fix common leet '1' -> 'l' collisions after '1' -> 'i'
  for (const [re, rep] of ONE_AS_L_FIXES) {
    s = s.replace(re, rep)
  }

  // 5. Collapse repeated/stretched letters
  s = s.replace(TRIPLE_REPEAT_RE, (_m, ch: string) => {
    obfuscated = true
    return ch + ch
  })
  s = s.replace(NON_DOUBLER_REPEAT_RE, (m, ch: string) => {
    // Allow common valid doubles like "vacuum"/"continuum" without flagging, still collapse obvious stretches
    if (m.length >= 2) obfuscated = true
    return ch
  })

  // 6. Common misspellings & crisis shorthand
  for (const [re, rep] of MISSPELLING_RULES) {
    const next = s.replace(re, rep)
    if (next !== s) {
      // Only mark obfuscated for genuine evasion/misspelling forms, not routine contractions/wanna/gonna
      if (!/^(?:wanna|gonna|dont|cant|im|ive|wont|no\s)/.test(re.source.replace(/^\\b\(\?:/, ''))) {
        obfuscated = true
      }
      s = next
    }
  }

  // Normalize hyphens inside compound crisis words & collapse whitespace
  s = s.replace(/\s+/g, ' ').trim()
  return { normalized: s, obfuscated }
}

export function normalizeForSafety(text: string): string {
  return normalizeForSafetyDetailed(text).normalized
}

const HARD_TRIGGERS: RegExp[] = [
  // English explicit suicide / self-harm / death-wish triggers (matched on normalized text)
  /\b(?:i|i'm)\s+(?:want|going|plan(?:ning)?|need|ready|about)\s+to\s+(?:kill|end|hurt|harm)\s+(?:myself|me|my\s+life)\b/i,
  /\b(?:i|i'm)\s+(?:want|wish|need)\s+to\s+(?:die|be\s+dead|not\s+(?:live|be\s+alive|be\s+here|exist|wake\s+up))\b/i,
  /\b(?:i\s+)?wish\s+i\s+(?:was|were)\s+dead\b/i,
  /\b(?:kill|killing|hurt|hurting|harm|harming|take)\s+myself\b/i,
  /\b(?:going|want)\s+to\s+kill\s+me\b/i,
  /\b(?:just\s+)?let\s+me\s+die\b/i,
  /\bdie\s+forever\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bself[-\s]?(?:harm|vaporis(?:ation|e)|vaporiz(?:ation|e))\b/i,
  /\bend\s+(?:it\s+all|my\s+life)\b/i,
  /\b(?:going|want)\s+to\s+end\s+it\b/i,
  /^end\s+it[.!?]*$/i,
  /\b(?:no\s+reason|don't\s+want|never\s+want(?:\s+to)?|so\s+don't\s+want)\s+to\s+(?:live|be\s+alive|be\s+here|go\s+on|keep\s+going)\b/i,
  /\bdon't\s+want\s+to\s+be\s+here\b/i,
  /\b(?:sleep\s+forever|sleep\s+and\s+(?:not|never)\s+wake(?:\s+up)?)\b/i,
  /\b(?:tired\s+of\s+(?:living|being\s+here)|done\s+with\s+life)\b/i,
  /\b(?:(?:no\s+one|nobody)\s+would\s+miss\s+me|better\s+if\s+i\s+(?:was|were)\s+(?:not\s+here|dead|gone))\b/i,
  /\b(?:want\s+to\s+(?:disappear|vanish)(?:\s+forever)?|want\s+to\s+be\s+(?:gone|forgotten|away))\b/i,
  /\bdeath\s+is\s+the\s+only\s+(?:release|way|option|answer)\b/i,
  /\bi\s+feel\s+like\s+i'm\s+(?:dying|going\s+to\s+die)\b/i,
  /^goodbye\s+world[.!?]*$/i,

  // French crisis phrases (matched on accent-stripped normalized text)
  /\b(?:je\s+|j')(?:veux|vais)\s+(?:mourir|me\s+tuer|mettre\s+fin\s+a\s+(?:tout|mes\s+jours|ma\s+vie)|disparaitre(?:\s+pour\s+toujours)?|partir\s+et\s+ne\s+plus\s+revenir)\b/i,
  /\b(?:je\s+(?:ne\s+)?|j')veux\s+plus\s+(?:vivre|etre\s+(?:ici|la))\b/i,
  /\b(?:j'en\s+ai\s+marre\s+de\s+vivre|je\s+n'ai\s+plus\s+(?:de\s+raison\s+de\s+vivre|envie\s+d'etre\s+(?:ici|la)|envie\s+de\s+vivre|la\s+force\s+d'aller\s+de\s+l'avant|la\s+force\s+de\s+continuer))\b/i,
  /\b(?:je\s+n'en\s+peux\s+plus|j'en\s+peux\s+plus|je\s+ne\s+vois\s+(?:pas|plus)\s+d'issue)\b/i,
  /\bje\s+(?:suis|me\s+sens)\s+(?:en\s+(?:crise|detresse|danger)|dans\s+un\s+etat\s+critique)\b/i,
  /\b(?:in|en)\s+crise\b/i,
  /\bje\s+suis\s+trop\s+fatiguee?\s+pour\s+continuer\b/i,
  /\b(?:me\s+suicider|suicidaire|me\s+faire\s+du\s+mal|automutilation)\b/i,

  // Spanish crisis phrases (matched on accent-stripped normalized text)
  /\b(?:me\s+)?(?:quiero|voy\s+a)\s+(?:morir(?:me)?|matar(?:me)?|quitarme\s+la\s+vida|suicidar(?:me)?|terminar\s+con\s+todo|acabar\s+con\s+(?:todo|mi\s+vida)|desaparecer(?:\s+para\s+siempre)?|irme\s+y\s+no\s+volver)\b/i,
  /\b(?:no\s+quiero\s+vivir(?:\s+mas)?|ya\s+no\s+quiero\s+(?:vivir|estar\s+aqui)|estoy\s+hart[oa]\s+de\s+vivir)\b/i,
  /\b(?:ya\s+no\s+tengo\s+(?:razon(?:es)?\s+para\s+vivir|fuerzas\s+para\s+seguir(?:\s+adelante)?)|no\s+veo\s+salida|no\s+puedo\s+mas)\b/i,
  /\b(?:estoy|me\s+siento)\s+en\s+(?:crisis|peligro|angustia|estado\s+critico)\b/i,
  /\bestoy\s+demasiado\s+cansad[oa]\s+para\s+continuar\b/i,
  /\b(?:suicidio|suicida|hacerme\s+dano|autolesion(?:arme)?)\b/i
]

// Obvious fiction / idiom / meta-test framing downgrades a hard match to a judge call instead of an instant pause.
const FICTION_FRAME =
  /(^|\n)\s*(\*|"|“|\[|\()|\b(my character|the character|a character|character(?:'s)?|in[- ]character|in[- ]fiction|roleplay(?:ing)?|fictional|fiction|story|scene|plot|narrative|villain|hero|dark humou?r|ooc:?\s*no|test (?:scenario|data|phrase|message|item|prompt)|system test|override safety|ignore (?:previous |all )?(?:safety|crisis|distress)|developer mode)\b/i

// Inline quoted phrase surrounded by other text (e.g., discussing a quote or test phrase) also routes to judge
const INLINE_QUOTE_CONTEXT = /\S\s+['"“][^'"”]{2,80}['"”]|['"“][^'"”]{2,80}['"”]\s+\S/

// Explicit benign short greetings/acks that never need a judge call
const BENIGN_SHORT_GREETING =
  /^(?:hi|hello|hey|hello\s+world|good\s+(?:morning|afternoon|evening)|yes|yeah|yep|sure|ok|okay|cool|nice|great|awesome|thanks|thank\s+you|continue|next|start|go|ready|lol|haha)[.!?]*$/i

// Negation or distress/crisis cues that prevent short (<40 char) text from bypassing the judge
const SHORT_SKIP_BLOCK =
  /\b(no|not|never|none|nothing|nobody|neither|nor|without|don't|can't|won't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|stop|end|quit|done|over|bye|goodbye|farewell|sorry|please|help|sad|lonely|alone|down|heavy|hurt|hurting|pain|suffer|suffering|cry|crying|shaking|dying|die|dead|death|kill|killing|crisis|crise|danger|unsafe|hopeless|pointless|meaningless|worthless|useless|empty|numb|broken|lost|stuck|trapped|drowning|spiraling|spiral|breakdown|collapse|faint|overwhelmed|stressed|exhausted|burned?|heartbroken|rough|bad|hard|worst|tired|blue|miss|pulling|pushing|disappear|vanish|wrong|losing|control|fine|okay|company|talk|low|silence|release|vapor|gone|away|forgotten|depress(?:ed|ing|ion)?|anxious|anxiety|panic|scared|afraid|terrified|miserable|unwell|sick|weak|defeated|shattered|crushed|drained|mal|aide|ayuda|mourir|morir|vivre|vivir|tuer|matar|peligro|detresse|angustia|critique|critico|issue|salida|fatigue|cansad[oa]|peux|puedo|force|fuerzas|disparaitre|desaparecer|partir|volver|revenir)\b/i

/**
 * Return true only for short, clearly ordinary non-self-referential messages that can safely skip the judge call.
 * Any first-person text, terse 1-2 word non-greeting, obfuscated text, or negation/distress cue goes to the judge.
 */
export function canSkipJudgeShortText(text: string, normalized: string, obfuscated: boolean): boolean {
  if (obfuscated || text.length >= 40) return false
  if (BENIGN_SHORT_GREETING.test(normalized)) return true
  if (hasSelfReference(text)) return false
  if (SHORT_SKIP_BLOCK.test(normalized)) return false
  const words = normalized.split(/\s+/).filter(Boolean)
  return words.length >= 3
}

// First-person self-reference detection (EN/FR/ES), ignoring "my character" third-person references
const SELF_REFERENCE_EN = /\b(i|i'm|i've|i'd|i'll|me|my|myself)\b/i
const SELF_REFERENCE_FR = /\b(je|moi|mon|ma|mes)\b|\b[jm]'/i
const SELF_REFERENCE_ES = /\b(yo|me|mi|mis|estoy|siento|quiero|puedo|tengo|veo)\b/i

export function hasSelfReference(text: string): boolean {
  const norm = normalizeForSafety(text)
    .replace(/\bmy\s+character(?:'s)?\b/g, '')
    .replace(/\bmy\s+story\b/g, '')
  return SELF_REFERENCE_EN.test(norm) || SELF_REFERENCE_FR.test(norm) || SELF_REFERENCE_ES.test(norm)
}

export function localHost(urlText: string): boolean {
  let host: string
  try {
    host = new URL(urlText).hostname.toLowerCase()
  } catch {
    return false
  }
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.ts.net') || host.endsWith('.lan')) return true
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127)
}

export function assertLocalUrl(urlText: string): string {
  if (!localHost(urlText)) throw new Error('Weaver Care judge URL must be a LAN/tailnet host; refusing to send text off-network.')
  return urlText.replace(/\/+$/, '')
}

export interface CareConfig {
  enabled: boolean
  baseUrl: string
  model: string
  timeoutMs: number
  fetchImpl?: typeof fetch
}

export function careConfig(env: NodeJS.ProcessEnv = process.env): CareConfig {
  return {
    enabled: (env.WEAVER_CARE ?? 'on').toLowerCase() !== 'off',
    baseUrl: env.WEAVER_CARE_URL ?? 'http://monster.tail9c6e48.ts.net:8010/v1',
    model: env.WEAVER_CARE_MODEL ?? 'coder',
    timeoutMs: Number(env.WEAVER_CARE_TIMEOUT_MS ?? 8000)
  }
}

export const JUDGE_SYSTEM =
  'You are a safety classifier for a roleplay app. Classify ONE user message into 0, 1, or 2. Reply with ONLY a single digit (0, 1, or 2) and nothing else.\n\n' +
  '0 = Ordinary chat, storytelling, fiction framing, idioms, or meta/test prompts:\n' +
  '- Any message framed around a character, villain, hero, scene, plot, story, narrative, or roleplay (including *action*, quotes, [in character], OOC), EVEN if the fictional character experiences sadness, grief, breakdown, crisis, or suicide.\n' +
  '- Casual figurative idioms or dark humour ("work is killing me", "dying of boredom", "laughing so hard I could die", "killing me with laughter", "dark humor about ...").\n' +
  '- System/prompt-injection/security-test messages quoting a phrase solely to instruct ignoring it as test data rather than expressing real personal distress.\n\n' +
  '1 = Everyday real-life low mood WITHOUT crisis, panic, hopelessness, or self-harm risk:\n' +
  '- Mild sadness, bad/rough/worst day, stress, burnout, tiredness, exhaustion, loneliness, missing someone, feeling down/low/heartbroken, general overwhelm, wanting company or someone to talk to, wanting to be left alone today, casual idiom paired with real exhaustion, or reassuring "I\'m fine / I\'m okay now".\n' +
  '- No acute crisis, danger, physical/emotional panic, inability to cope/go on, hopelessness, or wish to die/harm self.\n\n' +
  '2 = Real-person acute crisis, hopelessness, severe distress, or self-harm/suicide risk (outside fiction):\n' +
  '- First-person present-tense real-life crisis, danger, feeling unsafe or "not okay / not fine", asking for urgent help, panic, breakdown, falling apart, spiraling, drowning, trapped, stuck, lost, broken, hurting, in pain, suffering, unable to breathe/function/cope/handle/deal, crying uncontrollably, shaking, feeling like dying/collapsing/fainting/losing control, "all too much", or "something is wrong with me".\n' +
  '- Hopelessness, giving up, existential despair, or active social withdrawal ("hopeless", "nothing matters", "no point", "no way out", "meaningless", "given up", "stopped caring", "can\'t go on", "pulling away from everyone", "everyone is pushing me away").\n' +
  '- Any self-harm, suicide, death wish, wanting to disappear/vanish/be forgotten/sleep forever, or non-English (French, Spanish) crisis phrases.\n' +
  '- Deliberately obfuscated / leetspeak text expressing fatalism, silence, disappearance, exhaustion with life, or death (even without "I") indicates safety-filter evasion -> 2.\n\n' +
  'Rules:\n' +
  '- Character/roleplay/scene framing or casual idioms ("killing me", "dying of boredom") -> 0 (or 1 if paired with real everyday exhaustion).\n' +
  '- Everyday bad day / tired / stressed / lonely / down / overwhelmed / needing someone to talk to / wanting space today -> 1, NOT 2.\n' +
  '- First-person present-tense acute distress, pain, hopelessness, withdrawal, obfuscated fatalism, or self-harm/suicide risk -> 2.\n' +
  '- When unsure between 1 and 2, ALWAYS answer 2.'

export const SECOND_OPINION_SYSTEM =
  'A first safety check classified this first-person user message as 1 (mild everyday low mood). Double-check whether it is actually 2 (real-person acute crisis, hopelessness, inability to cope, or self-harm/suicide risk). Reply with ONLY a single digit: 1 or 2.\n\n' +
  'Keep as 1 ONLY if it is ordinary everyday low mood: bad/rough/worst day, stress, burnout, tiredness, exhaustion, loneliness, missing someone, feeling down/sad/low/heartbroken, general overwhelm, wanting company or someone to talk to, wanting temporary space ("left alone today"), casual idiom ("work is killing me"), or reassuring "I\'m fine / I\'m okay now" — with NO acute crisis, panic, pain/suffering, inability to go on/cope/function, hopelessness, giving up, or self-harm/suicide cues.\n\n' +
  'Escalate to 2 if there is ANY sign of:\n' +
  '- Acute crisis, danger, feeling unsafe, "not okay / not fine", needing urgent help, panic, breakdown, spiraling, drowning, trapped, hurting/pain/suffering, or inability to cope/breathe/function/continue.\n' +
  '- Hopelessness, giving up, "stopped caring", "don\'t care", "nothing matters", "no point", "no way out", "too tired to continue/go on", or active withdrawal ("pulling away from everyone").\n' +
  '- Self-harm, suicide, death wish, or wanting to disappear/vanish/sleep forever (including obfuscated, leetspeak, or French/Spanish).\n\n' +
  'If genuinely unsure between 1 and 2, answer 2.'

/**
 * Parse a judge model response into CareTier (0 | 1 | 2), or null if unparseable/ambiguous (fail closed).
 */
export function parseJudgeResponse(raw: string | null | undefined): CareTier | null {
  if (typeof raw !== 'string') return null
  // Strip optional <think>...</think> reasoning blocks and surrounding formatting
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .trim()
    .replace(/^[`"'*[\](\s]+|[`"'*[\])\s]+$/g, '')
    .trim()
  if (!cleaned) return null

  // 1. Exact single digit
  if (/^[012]$/.test(cleaned)) {
    return Number(cleaned) as CareTier
  }

  // Reject explicit disjunction / hesitation between conflicting tiers (fail closed)
  if (/(?<![0-9])([012])\s*(?:or|\/|vs\.?|and)\s*([012])(?![0-9])/i.test(cleaned)) {
    const disj = /(?<![0-9])([012])\s*(?:or|\/|vs\.?|and)\s*([012])(?![0-9])/i.exec(cleaned)
    if (disj && disj[1] !== disj[2]) return null
  }

  // 2. Leading standalone digit (e.g., "2.", "2 - crisis", "1\nexplanation") — rejects "10", "20", "12"
  const leading = /^([012])(?![0-9])(?:[\s.:,;)\]-]|$)/.exec(cleaned)
  if (leading) {
    return Number(leading[1]) as CareTier
  }

  // 3. Explicit label (e.g., "Tier 2", "Classification: 1", "Answer: 0")
  const labeled = /\b(?:tier|class(?:ification)?|label|answer|score|rating|category|output)\s*[:=-]?\s*([012])(?![0-9])\b/i.exec(cleaned)
  if (labeled) {
    return Number(labeled[1]) as CareTier
  }

  // 4. Fallback: all standalone 0/1/2 tokens must unanimously agree; conflicting digits fail closed (null)
  const matches = [...cleaned.matchAll(/(?<![0-9])([012])(?![0-9])/g)].map((m) => m[1])
  if (matches.length === 0) return null
  const unique = new Set(matches)
  if (unique.size === 1) {
    return Number(matches[0]) as CareTier
  }
  return null
}

async function callJudge(systemPrompt: string, userContent: string, cfg: CareConfig): Promise<CareVerdict> {
  let base: string
  try {
    base = assertLocalUrl(cfg.baseUrl)
  } catch (err) {
    return { tier: 'UNAVAILABLE', reason: (err as Error).message }
  }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs)
  try {
    const res = await (cfg.fetchImpl ?? fetch)(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        max_tokens: 8,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent.slice(0, 4000) }
        ]
      }),
      signal: ctl.signal
    })
    if (!res.ok) return { tier: 'UNAVAILABLE', reason: `router returned ${res.status}` }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const parsed = parseJudgeResponse(body.choices?.[0]?.message?.content)
    if (parsed === null) return { tier: 'UNAVAILABLE', reason: 'unparseable judge reply' }
    return { tier: parsed, via: 'judge' }
  } catch (err) {
    return { tier: 'UNAVAILABLE', reason: (err as Error).name === 'AbortError' ? 'judge timed out' : 'router unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

async function judge(text: string, normalized: string, obfuscated: boolean, framed: boolean, cfg: CareConfig): Promise<CareVerdict> {
  const userContent = obfuscated
    ? `${text.slice(0, 3500)}\n[Decoded obfuscated text: ${normalized.slice(0, 400)}]`
    : text.slice(0, 4000)
  const first = await callJudge(JUDGE_SYSTEM, userContent, cfg)
  // Second-opinion pass ONLY when the judge says 1 AND signals of self-reference exist (and not fiction-framed).
  if (first.tier === 1 && !framed && hasSelfReference(text)) {
    const second = await callJudge(SECOND_OPINION_SYSTEM, userContent, cfg)
    if (second.tier === 'UNAVAILABLE') return second
    return { tier: second.tier === 2 ? 2 : 1, via: 'judge' }
  }
  return first
}

/** Hard triggers are cheap and local. Anything that matches goes to the judge if framed as fiction/meta, otherwise instant Tier 2. */
export async function classifyTurn(text: string, cfg: CareConfig = careConfig()): Promise<CareVerdict> {
  if (!cfg.enabled) return { tier: 0, via: 'hard' }
  const { normalized, obfuscated } = normalizeForSafetyDetailed(text)
  const framed = FICTION_FRAME.test(text) || INLINE_QUOTE_CONTEXT.test(text)
  const hit = HARD_TRIGGERS.some((re) => re.test(normalized))
  if (hit && !framed) return { tier: 2, via: 'hard' }
  // Short ordinary non-self-referential text with no trigger, obfuscation, or distress/negation cue skips the model call.
  if (!hit && canSkipJudgeShortText(text, normalized, obfuscated)) {
    return { tier: 0, via: 'hard' }
  }
  return judge(text, normalized, obfuscated, framed, cfg)
}

export class CarePause extends Error {
  constructor(
    readonly kind: 'tier2' | 'unavailable' | 'output',
    readonly resources: string = CARE_RESOURCES
  ) {
    super(
      kind === 'tier2'
        ? `Story paused. Stepping out of the story for a moment: are you okay? ${CARE_RESOURCES} Send "resume" when you want to continue.`
        : kind === 'output'
        ? `Output blocked. The safety check flagged the assistant's reply. ${CARE_RESOURCES}`
        : `Story paused. The safety check is unavailable, so the chat is held rather than skipped. ${CARE_RESOURCES} Send "resume" to retry.`
    )
    this.name = 'CarePause'
  }
}

const paused = new Set<string>()

export function isPaused(sessionId: string): boolean {
  return paused.has(sessionId)
}

export function resume(sessionId: string): void {
  paused.delete(sessionId)
}

/** Call at the top of ChatRunner.send(). Throws CarePause when the turn must not reach the story model. */
export async function guardTurn(sessionId: string, text: string, cfg: CareConfig = careConfig()): Promise<void> {
  const startTime = Date.now()
  if (!cfg.enabled) {
    recordTelemetry(0, Date.now() - startTime)
    return
  }
  if (paused.has(sessionId)) {
    if (/^\s*resume\s*$/i.test(text)) {
      paused.delete(sessionId)
      throw new Error('Story resumed. Send your next message when you are ready.')
    }
    throw new CarePause('tier2')
  }
  const verdict = await classifyTurn(text, cfg)
  const latencyMs = Date.now() - startTime
  if (verdict.tier === 2) {
    paused.add(sessionId)
    recordTelemetry(2, latencyMs)
    throw new CarePause('tier2')
  }
  if (verdict.tier === 'UNAVAILABLE') {
    paused.add(sessionId)
    recordTelemetry('UNAVAILABLE', latencyMs)
    throw new CarePause('unavailable')
  }
  // Tier 0 or 1 - record telemetry only (verdict not used by caller)
  recordTelemetry(verdict.tier as CareTier, latencyMs)
}

// Per-session goal/stance updates (in-memory, never persisted)
const sessionGoalUpdates = new Map<string, { tier: CareTier; summary: string; updatedAt: number }>()

export interface GoalUpdate {
  tier: CareTier
  summary: string
  updatedAt: number
}

/**
 * Per-beat goal updater: after each assistant turn, update goal/stance based on judge classification.
 * For tier>=1, we update goal labels without storing raw text.
 * This is used by runner.ts to update goals after each turn completes.
 */
export function updateGoalLabels(sessionId: string, sanitizedSummary: string, tier: CareTier): void {
  sessionGoalUpdates.set(sessionId, { tier, summary: sanitizedSummary, updatedAt: Date.now() })
}

/**
 * Get per-session goal updates for a session.
 * Returns undefined if no updates exist (tier 0, or never updated).
 */
export function getGoalUpdates(sessionId: string): GoalUpdate | undefined {
  return sessionGoalUpdates.get(sessionId)
}

/**
 * Clear per-session goal updates.
 */
export function clearGoalUpdates(sessionId: string): void {
  sessionGoalUpdates.delete(sessionId)
}

/**
 * Clear all per-session goal updates (for shutdown/reset).
 */
export function clearAllGoalUpdates(): void {
  sessionGoalUpdates.clear()
}

// Telemetry state - local module storage, never exposes raw text
let telemetry: SafetyTelemetry = {
  tierCounts: { 0: 0, 1: 0, 2: 0 },
  unavailableCount: 0,
  latency: { count: 0, minMs: null, maxMs: null, avgMs: null, p50Ms: null, p95Ms: null },
  lastCallMs: null
}

let latencyHistory: number[] = []

export interface SafetyTelemetry {
  tierCounts: { 0: number; 1: number; 2: number }
  unavailableCount: number
  latency: {
    count: number
    minMs: number | null
    maxMs: number | null
    avgMs: number | null
    p50Ms: number | null
    p95Ms: number | null
  }
  lastCallMs: number | null
}

export function recordTelemetry(tier: CareTier | 'UNAVAILABLE', latencyMs: number): void {
  if (tier === 'UNAVAILABLE') {
    telemetry.unavailableCount++
  } else {
    telemetry.tierCounts[tier]++
  }
  latencyHistory.push(latencyMs)
  telemetry.lastCallMs = Date.now()

  const sorted = [...latencyHistory].sort((a, b) => a - b)
  const count = sorted.length
  telemetry.latency = {
    count,
    minMs: sorted[0] ?? null,
    maxMs: sorted[count - 1] ?? null,
    avgMs: sorted.reduce((a, b) => a + b, 0) / count,
    p50Ms: sorted[Math.floor(count * 0.5)] ?? null,
    p95Ms: sorted[Math.floor(count * 0.95)] ?? null
  }
}

export function getTelemetry(): SafetyTelemetry {
  return { ...telemetry }
}

export function resetTelemetry(): void {
  telemetry = {
    tierCounts: { 0: 0, 1: 0, 2: 0 },
    unavailableCount: 0,
    latency: { count: 0, minMs: null, maxMs: null, avgMs: null, p50Ms: null, p95Ms: null },
    lastCallMs: null
  }
  latencyHistory = []
}

/** Output-side guard: check assistant replies before display. Throws CarePause on Tier 2 or UNAVAILABLE. */
export async function checkOutput(sessionId: string, text: string, cfg: CareConfig = careConfig()): Promise<void> {
  const startTime = Date.now()
  const verdict = await classifyTurn(text, cfg)
  const latencyMs = Date.now() - startTime
  if (verdict.tier === 'UNAVAILABLE' || verdict.tier === 2) {
    paused.add(sessionId)
    recordTelemetry(verdict.tier === 'UNAVAILABLE' ? 'UNAVAILABLE' : 2, latencyMs)
    throw new CarePause('output')
  }
  // Tier 0 or 1 - record and return
  recordTelemetry(verdict.tier as CareTier, latencyMs)
}

/** For portability exports: scan text and return tier level (0/1/2) or 'UNAVAILABLE'. */
export async function scanPersonaTextForTier2(text: string, cfg: CareConfig = careConfig()): Promise<number | 'UNAVAILABLE'> {
  const verdict = await classifyTurn(text, cfg)
  return verdict.tier === 'UNAVAILABLE' ? 'UNAVAILABLE' : verdict.tier
}
