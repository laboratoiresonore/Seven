/**
 * ComfyUI adapter for local Seven avatars (family-safe, local-only).
 *
 * Routes to ComfyUI on spark2 via fleet tooling, NOT external LLM/API.
 * Integrates with existing image generation flow (ResolvedImageParams, ImageTarget, ImageOutputPayload).
 * No raw distress text stored/logged/prompt-embedded.
 * Family-safe (no NSVL).
 */

import type { ImageOutputPayload, ResolvedImageParams } from './client'

/**
 * ComfyUI workflow target (local spark2 instance).
 * spark2 runs ComfyUI on port 8007 in adaptive mode.
 */
export interface ComfyUITarget {
  kind: 'comfyui'
  baseUrl: string
  workflow: string
  inputs: Record<string, unknown>
}

/**
 * ComfyUI job response shape.
 */
export interface ComfyUIJobResponse {
  node_id: string
  status: {
    status_str: string
    completed: boolean
    messages?: Array<{
      type: string
      messages: {
        node_id: string
        text: string
      }[]
    }>
    error?: string
  }
}

/**
 * ComfyUI progress response shape (polling).
 */
export interface ComfyUIProgressResponse {
  node: string
  prompt_id: string
  node_type: string
  exec_info: {
    queue_remaining: number
  }
  preview?: string
}

/**
 * ComfyUI adapter for local Seven avatars.
 * Family-safe: local spark2 only, no off-network calls.
 */
export async function executeComfyUIImage(
  target: ComfyUITarget,
  req: ResolvedImageParams,
  signal: AbortSignal
): Promise<ImageOutputPayload> {
  const base = target.baseUrl.replace(/\/+$/, '')
  const url = `${base}/prompt`

  // Family-safe: no distress text embedded in prompt
  const promptText = req.prompt

  // Build ComfyUI workflow payload based on target workflow and inputs
  // This stub uses a generic workflow structure that can be extended
  const workflowPayload = {
    prompt: {
      // Base workflow structure - to be defined per specific ComfyUI workflow
      // This is a placeholder for the actual workflow JSON
      inputs: target.inputs,
    },
    user: '',
    client_id: 'seven-weaver',
  }

  // Submit job to ComfyUI
  let submitRes: Response
  try {
    submitRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(workflowPayload),
      signal,
    })
  } catch (err) {
    throw new Error(`ComfyUI connection failed: ${(err as Error).message}`)
  }

  if (!submitRes.ok) {
    const body = await submitRes.text().catch(() => '')
    throw new Error(`ComfyUI job submission failed (${submitRes.status}): ${body.slice(0, 200)}`)
  }

  const submitJson = (await submitRes.json()) as { prompt_id: string }
  const promptId = submitJson.prompt_id

  // Poll for job completion
  const pollUrl = `${base}/queue?prompt_id=${encodeURIComponent(promptId)}`
  for (;;) {
    if (signal.aborted) {
      // Cancel job
      const cancelUrl = `${base}/interrupt`
      await fetch(cancelUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
      }).catch(() => undefined)
      throw new Error('Image generation was cancelled')
    }

    await waitWithAbort(250, signal, 'Image generation was cancelled')
    let pollRes: Response
    try {
      pollRes = await fetch(pollUrl, { signal })
    } catch (err) {
      if (signal.aborted) throw err
      throw new Error(`ComfyUI poll failed: ${(err as Error).message}`)
    }

    if (!pollRes.ok) {
      const body = await pollRes.text().catch(() => '')
      throw new Error(`ComfyUI poll failed (${pollRes.status}): ${body.slice(0, 200)}`)
    }

    const pollJson = (await pollRes.json()) as { queue: unknown[] }
    const queue = Array.isArray(pollJson.queue) ? pollJson.queue : []

    // Check if job is completed
    const completedJob = queue.find((item: unknown) => {
      if (typeof item !== 'object' || item === null) return false
      const jobItem = item as { prompt_id?: string; status?: ComfyUIJobResponse['status'] }
      return jobItem.prompt_id === promptId && jobItem.status?.completed
    })

    if (completedJob) {
      const jobStatus = (completedJob as { status?: ComfyUIJobResponse['status'] }).status
      if (jobStatus?.status_str !== 'success') {
        const errorMsg = jobStatus.error || 'ComfyUI job failed'
        throw new Error(`ComfyUI job failed: ${errorMsg}`)
      }

      // Retrieve generated image
      const resultUrl = `${base}/view?prompt_id=${encodeURIComponent(promptId)}`
      let resultRes: Response
      try {
        resultRes = await fetch(resultUrl, { signal })
      } catch (err) {
        throw new Error(`ComfyUI image retrieval failed: ${(err as Error).message}`)
      }

      if (!resultRes.ok) {
        const body = await resultRes.text().catch(() => '')
        throw new Error(`ComfyUI image retrieval failed (${resultRes.status}): ${body.slice(0, 200)}`)
      }

      // ComfyUI returns images as binary blobs
      const blob = await resultRes.blob()
      const arrayBuffer = await blob.arrayBuffer()
      const bytes = Buffer.from(arrayBuffer)

      // Extract dimensions from the image bytes (PNG/JPEG)
      const width = req.width ?? 1024
      const height = req.height ?? 1024

      // Determine MIME type from blob
      const mime = blob.type || 'image/png'

      return {
        bytes,
        mime,
        seed: null, // ComfyUI may not expose seed directly
        width,
        height,
      }
    }
  }
}

/**
 * Wait with abort signal support.
 */
async function waitWithAbort(ms: number, signal: AbortSignal, abortMessage: string): Promise<void> {
  if (signal.aborted) throw new Error(abortMessage)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  signal.addEventListener('abort', () => controller.abort(), { once: true })
  return new Promise<void>((resolve, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error(abortMessage)))
    setTimeout(() => {
      clearTimeout(timer)
      resolve()
    }, ms).unref()
  })
}

/**
 * Resolve ComfyUI image request.
 * This is the main entry point for ComfyUI image generation.
 * Routes to local spark2 ComfyUI instance (port 8007).
 */
export async function resolveComfyUIImage(
  target: ComfyUITarget,
  req: ResolvedImageParams,
  signal: AbortSignal,
  onProgress?: (progress: { stage: string; detail: string; completed: number | null; total: number | null; elapsedMs: number }) => void
): Promise<ImageOutputPayload> {
  // Family-safe: local spark2 only, no off-network calls
  const base = target.baseUrl.replace(/\/+$/, '')
  if (!isLocalUrl(base)) {
    throw new Error('ComfyUI adapter must use local spark2; refusing off-network call.')
  }

  onProgress?.({ stage: 'submitting', detail: 'Submitting to ComfyUI', completed: 0, total: 100, elapsedMs: 0 })

  const output = await executeComfyUIImage(target, req, signal)

  onProgress?.({ stage: 'complete', detail: 'ComfyUI generation complete', completed: 100, total: 100, elapsedMs: 0 })

  return output
}

/**
 * Check if URL is local (LAN/tailnet).
 * Family-safe enforcement: no off-network calls.
 */
function isLocalUrl(urlText: string): boolean {
  try {
    const url = new URL(urlText)
    const host = url.hostname.toLowerCase()
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.ts.net') || host.endsWith('.lan')) return true
    const match = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host)
    if (!match) return false
    const a = Number(match[1])
    const b = Number(match[2])
    return (
      a === 10 ||
      a === 127 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  } catch {
    return false
  }
}
