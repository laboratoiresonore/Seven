/**
 * Linux/AppImage runtime path resolution for Seven.
 * Local-only, fail-closed, never log raw user text.
 * Resolves writable directories (XDG data or user-chosen folder) for downloaded binaries/models.
 */

import path from 'node:path'

export interface RuntimePaths {
  /** The base data directory (XDG or custom) */
  dataDir: string
  /** The runtime directory for binaries (e.g., llama-server, judge models) */
  runtimeDir: string
  /** The default root for the helper (for install tracking) */
  defaultRoot: string
  /** Whether running inside an AppImage */
  isAppImage: boolean
}

/**
 * Resolve runtime directories based on platform and environment.
 * - AppImage: uses XDG data dir (~/.local/share/<app>) or custom folder
 * - Linux (non-AppImage): same as AppImage
 * - Windows: returns null (no change in behavior)
 *
 * @param platform - The Node.js platform ('linux', 'win32', etc.)
 * @param env - Process.env snapshot for environment detection
 * @param customDataDir - Optional user-chosen data folder (e.g., SD card on Steam Deck)
 * @returns RuntimePaths object with resolved directories, or null on Windows
 */
export function resolveRuntimeDir(
  platform: string,
  env: Record<string, string | undefined>,
  customDataDir?: string
): RuntimePaths | null {
  // Windows: no change in behavior (AppImage only on Linux)
  if (platform === 'win32') {
    return null
  }

  // Check if running inside an AppImage
  const appImageEnv = env.APPIMAGE
  const isAppImage = !!appImageEnv

  // Determine XDG data directory
  // Standard XDG base dir: ~/.local/share/<app>
  const xdgDataDir = (() => {
    const xdgDataHome = env.XDG_DATA_HOME?.trim()
    if (xdgDataHome) {
      return path.join(xdgDataHome, 'Seven')
    }
    // Fallback to ~/.local/share/Seven
    const home = env.HOME || env.USERPROFILE
    if (home) {
      return path.join(home, '.local', 'share', 'Seven')
    }
    // Fallback to temp folder if no home is set
    const tmpDir = env.TMPDIR || env.TEMP || '/tmp'
    return path.join(tmpDir, 'Seven')
  })()

  // Use custom data dir if provided (e.g., SD card on Steam Deck)
  const dataDir = customDataDir || xdgDataDir

  // Runtime directory for downloaded binaries and models
  const runtimeDir = path.join(dataDir, 'runtime')

  // Default root for helper install tracking
  const defaultRoot = path.join(runtimeDir, 'llama-server')

  return {
    dataDir,
    runtimeDir,
    defaultRoot,
    isAppImage,
  }
}

/**
 * Get the default runtime directory for llama-server.
 * Uses resolveRuntimeDir internally.
 */
export function llamaServerDefaultRoot(customDataDir?: string): string {
  const paths = resolveRuntimeDir(process.platform, process.env, customDataDir)
  return paths?.defaultRoot || path.join(process.cwd(), 'llama-server')
}

/**
 * Get the runtime directory for judge models.
 * Uses resolveRuntimeDir internally.
 */
export function judgeModelRoot(customDataDir?: string): string {
  const paths = resolveRuntimeDir(process.platform, process.env, customDataDir)
  return paths ? path.join(paths.dataDir, 'judge-models') : path.join(process.cwd(), 'judge-models')
}
