import { noteFailure } from '../../../util/report'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ParamSchema } from '@shared/game/core/params'
import type { InstallChoice } from '@shared/types'
import { registerHelper, type Choice, type Settings } from './registry'
import { appFolder } from './paths'
import { githubReleases, githubSource } from './github'
import { settingsOf } from './store'
import { readMachine, toChoices } from './machine'
import { unpackServer, verifyServer, VerifyServerOptions } from './serverBinary'
import { registerAttribution } from '../../../credits'
import { resolvedCacheDir } from '../../../chat/prefs'

registerAttribution({
  id: 'kiwix-tools',
  name: 'kiwix-tools',
  category: 'Local Library',
  license: 'GPL-3.0',
  url: 'https://github.com/kiwix/kiwix-tools',
  usedFor: 'Offline ZIM library server (kiwix-serve), downloaded on demand via Helper installer.',
  source: 'helper:kiwix-server'
})

export const KIWIX_SERVER = 'kiwix-server'

export interface KiwixServerLimits {
  stallSeconds: number
  stopSeconds: number
  logLines: number
  healthPollMs: number
  portRetries: number
}

export interface KiwixServerExeInfo {
  exe: string
  version: string
}

const SCHEMA: ParamSchema = {
  releasesUrl: { section: 'Updates', more: true, kind: 'text', default: 'https://api.github.com/repos/kiwix/kiwix-tools/releases', label: 'Releases address', description: 'Where Seven lists kiwix-tools releases (the GitHub releases API of the official repository).' },
  releasesCount: { section: 'Updates', more: true, kind: 'number', default: 10, min: 1, max: 50, label: 'Releases to list', description: 'How many of the newest releases Seven fetches when it checks.' },
  verifySeconds: { section: 'Loading and stopping', more: true, kind: 'number', default: 30, min: 1, label: 'Check time limit (seconds)', description: 'How long each check of an installed build (--version, --help) may run.' },
  loadStallSeconds: { section: 'Loading and stopping', kind: 'number', default: 120, min: 0, label: 'Give up loading after silence (seconds)', description: 'Stop kiwix-serve when it writes nothing for this long during startup. 0 waits forever.' },
  stopSeconds: { section: 'Loading and stopping', kind: 'number', default: 10, min: 1, label: 'Stop time limit (seconds)', description: 'How long Seven waits for kiwix-serve to exit before ending it forcibly.' },
  logLines: { section: 'Loading and stopping', more: true, kind: 'number', default: 200, min: 10, label: 'Log lines kept', description: 'How many of the last lines kiwix-serve writes Seven keeps and shows.' },
  portRetries: { section: 'Loading and stopping', more: true, kind: 'number', default: 5, min: 0, label: 'Port retries', description: 'How many more ports Seven tries when another program takes the port kiwix-serve was given.' },
  healthPollMs: { section: 'Loading and stopping', more: true, kind: 'number', default: 500, min: 100, label: 'Ready check interval (ms)', description: 'How often Seven asks a loading kiwix-serve whether it is ready.' }
}

export function kiwixLimits(): KiwixServerLimits {
  const s = settingsOf(KIWIX_SERVER)
  return {
    stallSeconds: Number(s.loadStallSeconds),
    stopSeconds: Number(s.stopSeconds),
    logLines: Number(s.logLines),
    healthPollMs: Number(s.healthPollMs),
    portRetries: Number(s.portRetries)
  }
}

function defaultRoot(): string {
  return path.join(appFolder(), 'runtime', 'kiwix-serve')
}

async function choices(assets: Choice['assets'], settings: Settings): Promise<Choice[]> {
  // kiwix-serve has a single cross-platform static binary; no build variants
  return toChoices([{
    build: 'kiwix-tools',
    label: 'kiwix-tools static binary',
    size: assets.find(a => a.name.includes('linux'))?.size ?? assets.find(a => a.name.includes('win'))?.size ?? 0,
    unavailable: false,
    notes: 'Static binary, no dependencies',
    files: assets.map(a => a.name)
  }])
}

// Verify options (currently unused, reserved for future use)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const VERIFY_OPTS: VerifyServerOptions = { requireVersion: false, listDevices: false }

registerHelper({
  id: KIWIX_SERVER,
  title: 'kiwix-serve',
  about: 'Runs an offline ZIM library server on localhost.',
  program: 'kiwix-serve',
  schema: SCHEMA,
  defaultRoot,
  source: githubSource,
  releases: (settings, signal) => githubReleases(String(settings.releasesUrl), Number(settings.releasesCount), signal),
  choices: (release, settings) => choices(release.assets, settings),
  unpack: (files, staging) => unpackKiwix(files, staging),
  verify: (folder, settings) => verifyKiwix(folder, Number(settings.verifySeconds)),
  activeBefore: (root) => {
    try {
      const value = JSON.parse(fs.readFileSync(path.join(root, 'installed.json'), 'utf8')) as { tag?: unknown; folder?: unknown }
      const folder = typeof value.folder === 'string' && value.folder ? value.folder : typeof value.tag === 'string' ? value.tag : null
      return folder
    } catch (err) {
      noteFailure(err, 'install', 'Could not read the installed kiwix-serve record')
      return null
    }
  }
})

async function unpackKiwix(files: string[], staging: string): Promise<string> {
  const build = files.find(f => f.endsWith('.tar.gz') || f.endsWith('.zip') || f.endsWith('.7z'))
  if (!build) throw new Error('kiwix-tools release has no archive file')
  
  let extractDir = staging
  if (build.endsWith('.tar.gz')) {
    extractDir = path.join(staging, 'kiwix-extract')
    fs.mkdirSync(extractDir, { recursive: true })
  } else if (build.endsWith('.zip')) {
    extractDir = path.join(staging, 'kiwix-extract')
    fs.mkdirSync(extractDir, { recursive: true })
  }
  
  const dirs = fs.readdirSync(extractDir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => path.join(extractDir, d.name))
  
  for (const dir of dirs) {
    const exeWin = path.join(dir, 'kiwix-serve.exe')
    const exeUnix = path.join(dir, 'kiwix-serve')
    if (fs.existsSync(exeWin) || fs.existsSync(exeUnix)) {
      return dir
    }
  }
  
  const exeWinDirect = path.join(staging, 'kiwix-serve.exe')
  const exeUnixDirect = path.join(staging, 'kiwix-serve')
  if (fs.existsSync(exeWinDirect) || fs.existsSync(exeUnixDirect)) {
    return staging
  }
  
  throw new Error('kiwix-serve binary not found in extracted archive')
}

async function verifyKiwix(folder: string, seconds: number): Promise<import('./registry').Checked> {
  const exeWin = path.join(folder, 'kiwix-serve.exe')
  const exeUnix = path.join(folder, 'kiwix-serve')
  const exe = fs.existsSync(exeWin) ? exeWin : fs.existsSync(exeUnix) ? exeUnix : null
  
  if (!exe) {
    return {
      ok: false,
      version: '',
      devices: '',
      help: '',
      flags: null,
      error: 'kiwix-serve binary not found'
    }
  }
  
  const run = (args: string[]): Promise<{ code: number | null; out: string }> => {
    return new Promise((resolve) => {
      const { execFile } = require('node:child_process')
      execFile(exe, args, { cwd: folder, windowsHide: true, timeout: seconds * 1000 }, (err, stdout, stderr) => {
        const code = err ? (typeof err.code === 'number' ? err.code : null) : 0
        resolve({ code, out: `${stdout}${stderr}`.replace(/\x1b\[[0-9;]*m/g, '').trim() })
      })
    })
  }
  
  const version = await run(['--version'])
  const help = await run(['--help'])
  
  const ok = version.code === 0 || help.code === 0
  const versionText = version.code === 0 ? version.out : help.out.split(/\r?\n/).find(l => l.trim()) ?? ''
  
  return {
    ok,
    version: versionText,
    devices: '',
    help: help.out,
    flags: null,
    error: ok ? null : version.out || help.out || `kiwix-serve did not run (exit code ${version.code ?? help.code ?? 'unknown'}).`
  }
}

// Helper functions for the managed server
export function kiwixServerExe(): string | null {
  const root = defaultRoot()
  const exeWin = path.join(root, 'kiwix-serve.exe')
  const exeUnix = path.join(root, 'kiwix-serve')
  return fs.existsSync(exeWin) ? exeWin : fs.existsSync(exeUnix) ? exeUnix : null
}

export function kiwixServerVersion(): string | null {
  const exe = kiwixServerExe()
  if (!exe) return null
  try {
    const { execFileSync } = require('node:child_process')
    const output = execFileSync(exe, ['--version'], { encoding: 'utf8', windowsHide: true })
    return output.trim()
  } catch (err) {
    return null
  }
}
