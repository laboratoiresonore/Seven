// Pure atmosphere state logic. No I/O, no network, no DOM. Labels/ids/scores only.

export const MOODS = [
  'peaceful', 'calm', 'mysterious', 'tense', 'epic',
  'urgent', 'romantic', 'horrific', 'melancholy', 'joyful',
] as const

/** Tension bands from WhimWeaver mood-conductor TENSION_TO_MOOD. */
export const TENSION_TO_MOOD: { min: number; max: number; mood: string }[] = [
  { min: 0.0, max: 0.2, mood: 'peaceful' },
  { min: 0.2, max: 0.4, mood: 'calm' },
  { min: 0.4, max: 0.6, mood: 'mysterious' },
  { min: 0.6, max: 0.8, mood: 'tense' },
  { min: 0.8, max: 1.0001, mood: 'epic' },
]

export const MAX_SCENES = 100
export const MAX_THEMES = 50
export const MAX_BEATS_PER_THEME = 100

export interface SceneMood { scene: string; mood: string; intensity: number; beat: number }
export interface ThemeBeat { beat: number; strength: number }
export interface ThemeEntry { theme: string; firstBeat: number; beats: ThemeBeat[] }
export interface AtmosphereState {
  beat: number
  currentScene: string | null
  scenes: SceneMood[]
  themes: ThemeEntry[]
}

export function emptyState(): AtmosphereState {
  return { beat: 0, currentScene: null, scenes: [], themes: [] }
}

/** Reduce a free-form value to a short label slug; never keeps sentences. */
export function sanitizeLabel(v: unknown, max = 32): string {
  const s = String(v ?? '').toLowerCase().replace(/[^a-z0-9_\- ]+/g, '').trim().replace(/\s+/g, '_')
  return s.slice(0, max)
}

export function clamp01(n: unknown, fallback = 0.5): number {
  const x = typeof n === 'number' ? n : Number(n)
  if (!Number.isFinite(x)) return fallback
  return Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000
}

export function moodForIntensity(intensity: number): string {
  const band = TENSION_TO_MOOD.find(b => intensity >= b.min && intensity < b.max)
  return band ? band.mood : 'calm'
}

export function setMood(state: AtmosphereState, sceneRaw: unknown, moodRaw: unknown, intensityRaw: unknown): SceneMood | { error: string } {
  const scene = sanitizeLabel(sceneRaw) || state.currentScene || 'scene_1'
  const intensity = clamp01(intensityRaw)
  const mood = sanitizeLabel(moodRaw) || moodForIntensity(intensity)
  state.beat += 1
  const entry: SceneMood = { scene, mood, intensity, beat: state.beat }
  const idx = state.scenes.findIndex(s => s.scene === scene)
  if (idx >= 0) state.scenes[idx] = entry
  else state.scenes.push(entry)
  if (state.scenes.length > MAX_SCENES) state.scenes = state.scenes.slice(-MAX_SCENES)
  state.currentScene = scene
  return entry
}

export function getMood(state: AtmosphereState, sceneRaw?: unknown): SceneMood | null {
  const scene = sceneRaw ? sanitizeLabel(sceneRaw) : state.currentScene
  if (!scene) return null
  return state.scenes.find(s => s.scene === scene) ?? null
}

export function trackTheme(state: AtmosphereState, themeRaw: unknown, strengthRaw: unknown): ThemeEntry | { error: string } {
  const theme = sanitizeLabel(themeRaw)
  if (!theme) return { error: 'theme label required' }
  const strength = clamp01(strengthRaw, 0.5)
  state.beat += 1
  let entry = state.themes.find(t => t.theme === theme)
  if (!entry) {
    entry = { theme, firstBeat: state.beat, beats: [] }
    state.themes.push(entry)
    if (state.themes.length > MAX_THEMES) state.themes = state.themes.slice(-MAX_THEMES)
  }
  entry.beats.push({ beat: state.beat, strength })
  if (entry.beats.length > MAX_BEATS_PER_THEME) entry.beats = entry.beats.slice(-MAX_BEATS_PER_THEME)
  return entry
}

export type Trend = 'rising' | 'falling' | 'steady' | 'new'

export function trendOf(beats: ThemeBeat[]): Trend {
  if (beats.length < 2) return 'new'
  const d = beats[beats.length - 1].strength - beats[0].strength
  if (d > 0.1) return 'rising'
  if (d < -0.1) return 'falling'
  return 'steady'
}

export interface ThemeReportRow { theme: string; mentions: number; first: number; current: number; trend: Trend }

export function themeReport(state: AtmosphereState): { beat: number; themes: ThemeReportRow[]; dominant: string | null; moodShift: string | null } {
  const themes: ThemeReportRow[] = state.themes.map(t => ({
    theme: t.theme,
    mentions: t.beats.length,
    first: t.beats[0]?.strength ?? 0,
    current: t.beats[t.beats.length - 1]?.strength ?? 0,
    trend: trendOf(t.beats),
  })).sort((a, b) => b.current - a.current || b.mentions - a.mentions)
  const ordered = [...state.scenes].sort((a, b) => a.beat - b.beat)
  let moodShift: string | null = null
  if (ordered.length >= 2) {
    const a = ordered[0], b = ordered[ordered.length - 1]
    moodShift = `${a.mood}(${a.intensity}) -> ${b.mood}(${b.intensity})`
  }
  return { beat: state.beat, themes, dominant: themes[0]?.theme ?? null, moodShift }
}

export function promptInjection(state: AtmosphereState): string {
  const parts: string[] = []
  const m = getMood(state)
  if (m) parts.push(`Current mood: ${m.mood} (intensity ${m.intensity})`)
  const top = themeReport(state).themes.slice(0, 3)
  if (top.length) parts.push('Themes: ' + top.map(t => `${t.theme} ${t.trend}`).join(', '))
  return parts.join('. ')
}
