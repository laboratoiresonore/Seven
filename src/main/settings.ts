import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { cleanBackdrop, cleanVoice, type AudioPrefs, type DropPrefs, type VoicePrefs, type ChatListPrefs, type Settings, type SidePanelPrefs, type TrayPin, type SafetyPrefs, DEFAULT_SAFETY_PREFS } from '@shared/types'
import { cleanProblemPrefs } from '@shared/problems'
import { cleanPortabilityPrefs } from '@shared/portability'
import { cleanStartColors } from '@shared/startColors'
import { cleanWidgetLook } from '@shared/widgetLook'
import { dataDir } from './paths'


const DEFAULT_MODELS_DIR = path.join(dataDir, 'models')

const DEFAULTS: Settings = {
  sidePanel: { open: false, width: 380, tab: 'files' },
  chatList: { open: true, width: 288 },
  dataList: { open: true, width: 288, closed: ['weblog', 'board'] },
  pagesList: { open: true, width: 288 },
  pagesWidth: 288,
  chatPictureHeight: 480,
  trayKinds: [],
  trayTabs: ['files', 'outputs', 'browser', 'commands', 'skills'],
  trayPins: [],
  favourites: [],
  avatarSize: 'small',
  backdrop: null,
  chatBackdrop: null,
  defaultTheme: 'seven',
  audio: { music: true, sounds: true, volume: 0.6 },
  voice: { on: true, fallback: null, piperPath: '', piperVoices: '' },
  modelFolders: [DEFAULT_MODELS_DIR],
  ambientBackground: true,
  lastView: 'chat',
  startWithWindows: false,
  droppedPictures: { ask: true, folder: '' },
  problems: cleanProblemPrefs(null),
  portability: cleanPortabilityPrefs(null),
  safety: DEFAULT_SAFETY_PREFS,
  startColors: null,
  widgetLook: null
}

const REMOTE_SETTINGS: Record<keyof Settings, boolean> = {
  sidePanel: true,
  chatList: true,
  dataList: true,
  pagesList: true,
  pagesWidth: true,
  chatPictureHeight: true,
  trayKinds: true,
  trayTabs: true,
  trayPins: true,
  favourites: true,
  avatarSize: true,
  backdrop: true,
  chatBackdrop: true,
  defaultTheme: true,
  audio: true,
  ambientBackground: true,
  lastView: true,
  voice: false,
  modelFolders: false,
  startWithWindows: false,
  droppedPictures: false,
  problems: false,
  portability: true,
  safety: true,
  startColors: false,
  widgetLook: false
}

export function remoteSettingsOut(value: Settings): Settings {
  const out = { ...value }
  for (const key of Object.keys(REMOTE_SETTINGS) as (keyof Settings)[]) {
    if (!REMOTE_SETTINGS[key]) (out as Record<keyof Settings, unknown>)[key] = structuredClone(DEFAULTS[key])
  }
  return out
}

export function remoteSettingsIn(patch: Partial<Settings>): Partial<Settings> {
  for (const key of Object.keys(patch) as (keyof Settings)[]) {
    if (!REMOTE_SETTINGS[key]) throw new Error(`The ${key} setting can only be changed on the PC.`)
  }
  return patch
}

function sidePanel(value: unknown): SidePanelPrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<SidePanelPrefs>
  return {
    open: typeof v.open === 'boolean' ? v.open : DEFAULTS.sidePanel.open,
    width: typeof v.width === 'number' && Number.isFinite(v.width) ? Math.round(Math.min(900, Math.max(280, v.width))) : DEFAULTS.sidePanel.width,
    tab: typeof v.tab === 'string' && /^[a-zA-Z][a-zA-Z0-9_:-]{0,63}$/.test(v.tab) ? v.tab : DEFAULTS.sidePanel.tab
  }
}

function chatList(value: unknown, fallback: ChatListPrefs = DEFAULTS.chatList, max = 560): ChatListPrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<ChatListPrefs>
  return {
    open: typeof v.open === 'boolean' ? v.open : fallback.open,
    width: typeof v.width === 'number' && Number.isFinite(v.width) ? Math.round(Math.min(max, Math.max(200, v.width))) : fallback.width,
    ...(Array.isArray(v.closed) ? { closed: v.closed.filter((c): c is string => typeof c === 'string').slice(0, 100) } : fallback.closed ? { closed: fallback.closed } : {}),
    ...(Array.isArray(v.shown) ? { shown: v.shown.filter((c): c is string => typeof c === 'string').slice(0, 100) } : {})
  }
}

function pins(value: unknown): TrayPin[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value
    .flatMap((v): TrayPin[] => {
      if (!v || typeof v !== 'object') return []
      const { kind, id, label, icon } = v as Record<string, unknown>
      if (typeof kind !== 'string' || !kind.trim() || typeof label !== 'string' || !label.trim()) return []
      const pin = { kind: kind.trim().slice(0, 64), id: typeof id === 'string' && id ? id.slice(0, 256) : null, label: label.trim().slice(0, 80), icon: typeof icon === 'string' && icon ? icon.slice(0, 40) : 'box' }
      const key = `${pin.kind}/${pin.id ?? ''}`
      if (seen.has(key)) return []
      seen.add(key)
      return [pin]
    })
}

function audio(value: unknown): AudioPrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<AudioPrefs>
  return {
    music: typeof v.music === 'boolean' ? v.music : DEFAULTS.audio.music,
    sounds: typeof v.sounds === 'boolean' ? v.sounds : DEFAULTS.audio.sounds,
    volume: typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.min(1, Math.max(0, v.volume)) : DEFAULTS.audio.volume
  }
}

function voice(value: unknown): VoicePrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<VoicePrefs>
  return {
    on: typeof v.on === 'boolean' ? v.on : DEFAULTS.voice.on,
    fallback: cleanVoice(v.fallback),
    piperPath: typeof v.piperPath === 'string' ? v.piperPath.trim() : '',
    piperVoices: typeof v.piperVoices === 'string' ? v.piperVoices.trim() : ''
  }
}

function droppedPictures(value: unknown): DropPrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<DropPrefs>
  return {
    ask: typeof v.ask === 'boolean' ? v.ask : DEFAULTS.droppedPictures.ask,
    folder: typeof v.folder === 'string' ? v.folder.trim() : DEFAULTS.droppedPictures.folder
  }
}

function cleanSafety(value: unknown): SafetyPrefs {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<SafetyPrefs>
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : DEFAULTS.safety.enabled,
    judgeUrl: typeof v.judgeUrl === 'string' && v.judgeUrl.trim() ? v.judgeUrl.trim() : DEFAULTS.safety.judgeUrl,
    model: typeof v.model === 'string' && v.model.trim() ? v.model.trim() : DEFAULTS.safety.model,
    timeoutMs: typeof v.timeoutMs === 'number' && Number.isFinite(v.timeoutMs) ? Math.round(v.timeoutMs) : DEFAULTS.safety.timeoutMs
  }
}

function sanitize(input: Partial<Settings>): Settings {
  return {
    chatList: chatList(input.chatList),
    dataList: chatList(input.dataList, DEFAULTS.dataList),
    pagesList: chatList(input.pagesList, { ...DEFAULTS.pagesList, width: typeof input.pagesWidth === 'number' && Number.isFinite(input.pagesWidth) ? Math.round(Math.min(640, Math.max(200, input.pagesWidth))) : DEFAULTS.pagesList.width }, 640),
    trayPins: pins(input.trayPins).slice(0, 24),
    favourites: pins(input.favourites),
    trayTabs: Array.isArray(input.trayTabs) ? [...new Set(input.trayTabs.filter((k): k is string => typeof k === 'string' && /^[\w:.-]{1,64}$/.test(k)))] : DEFAULTS.trayTabs,
    trayKinds: Array.isArray(input.trayKinds) ? [...new Set(input.trayKinds.filter((k): k is string => typeof k === 'string' && /^[\w:.-]{1,64}$/.test(k)))].slice(0, 30) : DEFAULTS.trayKinds,
    chatPictureHeight: typeof input.chatPictureHeight === 'number' && Number.isFinite(input.chatPictureHeight) && input.chatPictureHeight > 0 ? Math.round(input.chatPictureHeight) : DEFAULTS.chatPictureHeight,
    pagesWidth: typeof input.pagesWidth === 'number' && Number.isFinite(input.pagesWidth) ? Math.round(Math.min(640, Math.max(200, input.pagesWidth))) : DEFAULTS.pagesWidth,
    backdrop: cleanBackdrop(input.backdrop),
    chatBackdrop: cleanBackdrop(input.chatBackdrop),
    defaultTheme: typeof input.defaultTheme === 'string' && /^[\p{L}\p{N}-]{1,48}$/u.test(input.defaultTheme) ? input.defaultTheme : DEFAULTS.defaultTheme,
    audio: audio(input.audio),
    voice: voice(input.voice),
    avatarSize: input.avatarSize === 'medium' || input.avatarSize === 'large' || input.avatarSize === 'xl' ? input.avatarSize : 'small',
    sidePanel: sidePanel(input.sidePanel),
    modelFolders: Array.isArray(input.modelFolders)
      ? [...new Set(input.modelFolders.filter((f) => typeof f === 'string' && f.trim()))]
      : DEFAULTS.modelFolders,
    ambientBackground: typeof input.ambientBackground === 'boolean' ? input.ambientBackground : DEFAULTS.ambientBackground,
    lastView: typeof input.lastView === 'string' && input.lastView ? input.lastView : DEFAULTS.lastView,
    startWithWindows: typeof input.startWithWindows === 'boolean' ? input.startWithWindows : DEFAULTS.startWithWindows,
    droppedPictures: droppedPictures(input.droppedPictures),
    problems: cleanProblemPrefs(input.problems),
    portability: cleanPortabilityPrefs(input.portability),
    safety: cleanSafety(input.safety),
    startColors: cleanStartColors(input.startColors),
    widgetLook: cleanWidgetLook(input.widgetLook)
  }
}

class SettingsStore extends EventEmitter {
  private file = path.join(dataDir, 'settings.json')
  private value: Settings
  readonly loadError: unknown = null

  constructor() {
    super()
    let raw: Partial<Settings> = {}
    try {
      raw = JSON.parse(fs.readFileSync(this.file, 'utf8'))
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') this.loadError = err
      raw = {}
    }
    this.value = sanitize(raw)
    if (this.value.modelFolders.includes(DEFAULT_MODELS_DIR)) {
      try {
        fs.mkdirSync(DEFAULT_MODELS_DIR, { recursive: true })
      } catch {
        // Ignore if unwritable; user can change the folder in Settings.
      }
    }
  }

  get(): Settings {
    return { ...this.value, modelFolders: [...this.value.modelFolders] }
  }

  set(patch: Partial<Settings>): Settings {
    this.value = sanitize({ ...this.value, ...patch })
    fs.mkdirSync(dataDir, { recursive: true })
    fs.writeFileSync(this.file, JSON.stringify(this.value, null, 2), 'utf8')
    const next = this.get()
    this.emit('changed', next)
    return next
  }
}

export const settings = new SettingsStore()
