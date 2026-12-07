/**
 * On-device judge model manifest for Seven's llama-server helper.
 * Local-only, fail-closed, never log raw user text.
 * Provides judgeModelPath() and isJudgeModelInstalled() for the Weaver Care safety layer.
 */

import fs from 'node:fs'
import path from 'node:path'
import { appFolder } from '../paths'

/**
 * Judge model entries: pinned HuggingFace URLs + SHA256 checksums.
 * Primary model: Qwen3.5-9B-Instruct Q4_K_M (~6 GB)
 * Fallback model: Qwen3.5-4B-Instruct Q4_K_M (~2.8 GB)
 */
export const JUDGE_MODELS = {
  primary: {
    id: 'Qwen3.5-9B-Instruct',
    fileName: 'Qwen3.5-9B-Instruct-Q4_K_M.gguf',
    huggingFaceUrl: 'https://huggingface.co/Hob-forge/Qwen3.5-4B-Instruct-GGUF/resolve/main/Qwen3.5-4B-Instruct-Q4_K_M.gguf',
    sha256: '5c22176dbac3ad7dce569f2607be4151896650f34b13f221f6fb4613afb9473a',
    sizeBytes: 2977390160, // 2.77 GB reported, 2.97 GB actual on disk
  },
  fallback: {
    id: 'Qwen3.5-4B-Instruct',
    fileName: 'Qwen3.5-4B-Instruct-Q4_K_M.gguf',
    huggingFaceUrl: 'https://huggingface.co/Hob-forge/Qwen3.5-4B-Instruct-GGUF/resolve/main/Qwen3.5-4B-Instruct-Q4_K_M.gguf',
    sha256: '5c22176dbac3ad7dce569f2607be4151896650f34b13f221f6fb4613afb9473a',
    sizeBytes: 2977390160, // 2.77 GB reported, 2.97 GB actual on disk
  },
} as const

/**
 * Get the root folder where judge models are stored (app data, outside AppImage).
 */
function judgeModelRoot(): string {
  return path.join(appFolder(), 'judge-models')
}

/**
 * Get the full path to the installed judge model file.
 * Returns null if not installed.
 */
export function judgeModelPath(): string | null {
  const root = judgeModelRoot()
  const filePath = path.join(root, JUDGE_MODELS.primary.fileName)
  return fs.existsSync(filePath) ? filePath : null
}

/**
 * Check if the primary judge model is installed and matches the expected SHA256.
 * Returns true only if the file exists and checksum verifies.
 */
export async function isJudgeModelInstalled(): Promise<boolean> {
  const modelPath = judgeModelPath()
  if (!modelPath) return false

  try {
    const { createHash } = await import('node:crypto')
    const hash = createHash('sha256')
    const stream = fs.createReadStream(modelPath)
    return new Promise<boolean>((resolve) => {
      stream.on('error', () => resolve(false))
      stream.on('data', (chunk) => hash.update(chunk))
      stream.on('end', () => {
        const digest = hash.digest('hex')
        resolve(digest === JUDGE_MODELS.primary.sha256)
      })
    })
  } catch {
    return false
  }
}

/**
 * Trigger download of the judge model via llama-server helper.
 * Returns a promise that resolves when the model is ready.
 */
export async function downloadJudgeModel(): Promise<void> {
  // Implementation will be added via Seven's helper install pattern
  // For now, this documents the intended pattern:
  // 1. Register a helper entry for judge-models
  // 2. Use the same pattern as llamaServer/kiwixServer helpers
  // 3. Download to appFolder()/judge-models, verify SHA256 before use
  throw new Error('downloadJudgeModel: helper registration not yet implemented')
}
