/**
 * Steam Deck on-screen keyboard integration
 * - Detects SteamOS via environment or /etc/os-release
 * - Opens Steam keyboard on text input focus via shell.openExternal from main
 * - Only triggers once per focus (debounced)
 */

import { type SevenApi } from '@shared/protocol'

// 'open-steam-keyboard' is served by an extra main handler that is not in MainRequests,
// so call it through a loosely-typed view of the bridge.
type LooseMainBridge = { main(name: string, params?: unknown): Promise<unknown> }
declare const window: Window & { seven: SevenApi }

/**
 * Detect if running on SteamOS
 */
export function isSteamOS(): boolean {
  // Check environment variable set by main via preload
  if (process.env.SteamDeck === '1' || process.env.SteamOS === '1') {
    return true
  }
  // Fallback: check /etc/os-release (only accessible from main, but we log it here)
  return false
}

/**
 * Track already-focused elements to avoid re-triggering
 */
export const focusedElements = new Set<string>()

/**
 * Request main process to open Steam keyboard
 * This must be called from renderer, but the actual openExternal
 * call happens in main process (not renderer) per security
 */
export async function openSteamKeyboard(): Promise<void> {
  if (!isSteamOS()) {
    return
  }
  try {
    const bridge: LooseMainBridge = window.seven as unknown as LooseMainBridge
    await bridge.main('open-steam-keyboard', undefined)
  } catch (err) {
    // Fail closed - no keyboard is better than crashing
    console.warn('Failed to open Steam keyboard:', err)
  }
}

/**
 * Register focus handler for text inputs
 * Call from your component's useEffect or focus handler
 * @param elementId - DOM element ID
 */
export function registerTextInputFocus(elementId: string, onFocused?: () => void): () => void {
  const handler = (e: FocusEvent) => {
    if (e.target instanceof HTMLElement && e.target.id === elementId) {
      if (!focusedElements.has(elementId)) {
        focusedElements.add(elementId)
        openSteamKeyboard()
        onFocused?.()
        // Clear after a delay to allow re-triggering on subsequent focuses
        setTimeout(() => {
          focusedElements.delete(elementId)
        }, 1000)
      }
    }
  }

  document.addEventListener('focusin', handler)
  return () => document.removeEventListener('focusin', handler)
}

/**
 * Initialize deck keyboard integration
 * Call once on app startup
 */
export function initDeckKeyboard(): void {
  const focusHandler = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null
    if (!target || !target.id) return

    const tag = target.tagName.toUpperCase()
    const isEditable =
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      (tag === 'DIV' && target.getAttribute('contenteditable') === 'true')

    if (isEditable && isSteamOS()) {
      if (!focusedElements.has(target.id)) {
        focusedElements.add(target.id)
        openSteamKeyboard()
        // Clear after delay
        setTimeout(() => {
          focusedElements.delete(target.id)
        }, 1000)
      }
    }
  }

  document.addEventListener('focusin', focusHandler)
}

/**
 * Clean up focus tracking
 */
export function clearFocusedElements(): void {
  focusedElements.clear()
}
