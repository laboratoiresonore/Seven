/**
 * Spatial focus navigation for Steam Deck UX
 * - Arrow keys move focus to nearest focusable element in that direction
 * - Enter activates focused element
 * - Escape goes back/closes dialogs
 * - Disabled when text input has focus
 */

export type Rect = { x: number; y: number; width: number; height: number; id: string }
export type FocusableElement = { id: string; rect: Rect; element: HTMLElement }

/**
 * Get bounding rect of an element relative to viewport
 */
function getRect(element: HTMLElement): Rect {
  const rect = element.getBoundingClientRect()
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height, id: element.id || '' }
}

/**
 * Find the nearest focusable element in the given direction from the current element
 * Uses center-to-center Euclidean distance, weighted by direction
 */
export function findNearestInDirection(
  current: FocusableElement,
  candidates: FocusableElement[],
  direction: 'up' | 'down' | 'left' | 'right'
): FocusableElement | null {
  if (candidates.length === 0) return null

  const currentCenter = {
    x: current.rect.x + current.rect.width / 2,
    y: current.rect.y + current.rect.height / 2,
  }

  let bestCandidate: FocusableElement | null = null
  let bestScore = Infinity

  for (const candidate of candidates) {
    const cCenter = {
      x: candidate.rect.x + candidate.rect.width / 2,
      y: candidate.rect.y + candidate.rect.height / 2,
    }

    const dx = cCenter.x - currentCenter.x
    const dy = cCenter.y - currentCenter.y

    // Directional filtering: only consider elements that are in the target direction
    // A candidate is in the target direction if:
    // - For 'up': dy < 0 (above)
    // - For 'down': dy > 0 (below)
    // - For 'left': dx < 0 (left)
    // - For 'right': dx > 0 (right)
    // We also require that the absolute distance in the perpendicular direction is within a reasonable tolerance
    // (to handle diagonal candidates that are close in the primary direction)

    const perpendicularTolerance = Math.max(current.rect.width, current.rect.height) / 2

    let inDirection = true
    switch (direction) {
      case 'up':
        // Must be above (dy < 0) and not too far horizontally
        if (dy >= 0 || Math.abs(dx) > perpendicularTolerance) inDirection = false
        break
      case 'down':
        // Must be below (dy > 0) and not too far horizontally
        if (dy <= 0 || Math.abs(dx) > perpendicularTolerance) inDirection = false
        break
      case 'left':
        // Must be to the left (dx < 0) and not too far vertically
        if (dx >= 0 || Math.abs(dy) > perpendicularTolerance) inDirection = false
        break
      case 'right':
        // Must be to the right (dx > 0) and not too far vertically
        if (dx <= 0 || Math.abs(dy) > perpendicularTolerance) inDirection = false
        break
    }

    if (!inDirection) continue

    // Euclidean distance
    const dist = Math.sqrt(dx * dx + dy * dy)

    if (dist < bestScore) {
      bestScore = dist
      bestCandidate = candidate
    }
  }

  return bestCandidate
}

/**
 * Current focused element tracker
 */
let currentFocusedId: string | null = null

/**
 * Get the currently focused element
 */
export function getCurrentFocusedElement(): HTMLElement | null {
  if (!currentFocusedId) return document.activeElement as HTMLElement | null
  const el = document.getElementById(currentFocusedId)
  if (el) return el
  return null
}

/**
 * Set focus by ID and track it
 */
export function setFocusById(id: string): void {
  const el = document.getElementById(id)
  if (el) {
    el.focus()
    currentFocusedId = id
  }
}

/**
 * Clear tracked focus
 */
export function clearFocus(): void {
  currentFocusedId = null
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

/**
 * Handle keyboard navigation
 * Returns true if key was handled
 */
export function handleNavigationKey(e: KeyboardEvent): boolean {
  // Disable if text input has focus
  const active = document.activeElement
  if (active) {
    const tag = active.tagName.toUpperCase()
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.getAttribute('contenteditable') === 'true') {
      return false
    }
  }

  if (e.key === 'Enter') {
    // Activate current
    const el = getCurrentFocusedElement()
    if (el) {
      // Try click handler first
      if (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement || el.getAttribute('role') === 'button') {
        el.click()
        return true
      }
      // Fallback: try to trigger click via mouse event
      el.click()
      return true
    }
    return false
  }

  if (e.key === 'Escape') {
    // Go back / close dialogs
    const el = getCurrentFocusedElement()
    if (el) {
      // Check for back/cancel handlers
      const btn = el.closest<HTMLElement>('button, a, [role="button"]')
      if (btn) {
        const text = btn.textContent?.toLowerCase() || ''
        if (text.includes('back') || text.includes('cancel') || text.includes('close')) {
          btn.click()
          return true
        }
      }
      // No specific back button, try history back
      window.history.back()
      return true
    }
    return false
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const direction = e.key.toLowerCase() as 'up' | 'down' | 'left' | 'right'
    const focusable = getAllFocusableElements()
    const currentEl = getCurrentFocusedElement()
    if (!currentEl) {
      // No current focus, find best starting point (top-left first button)
      const firstButton = focusable.find(f => f.element instanceof HTMLButtonElement) || focusable[0]
      if (firstButton) {
        setFocusById(firstButton.id)
      }
      return true
    }

    const currentRect = getRect(currentEl)
    const currentFocusable: FocusableElement = { id: currentEl.id || '', rect: currentRect, element: currentEl }

    const nearest = findNearestInDirection(currentFocusable, focusable, direction)
    if (nearest) {
      setFocusById(nearest.id)
      return true
    }
    return false
  }

  return false
}

/**
 * Get all focusable elements in the document
 * (excluding those inside text inputs)
 */
function getAllFocusableElements(container: HTMLElement = document.body): FocusableElement[] {
  const focusableSelectors = [
    'button:not([disabled])',
    'a[href]',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
  ].join(', ')

  const elements = Array.from(container.querySelectorAll<HTMLElement>(focusableSelectors))
  // Filter out elements that are children of contenteditable or text inputs
  const focusable: FocusableElement[] = []

  for (const el of elements) {
    // Skip if inside a text input/textarea/contenteditable (unless it's the root)
    let parent: HTMLElement | null = el
    let inTextInput = false
    while (parent) {
      if (
        parent.tagName === 'INPUT' ||
        parent.tagName === 'TEXTAREA' ||
        parent.tagName === 'SELECT' ||
        parent.getAttribute('contenteditable') === 'true'
      ) {
        // Allow if this element itself is the input (not a child)
        if (el !== parent) {
          inTextInput = true
          break
        }
      }
      parent = parent.parentElement
    }

    if (!inTextInput) {
      const rect = getRect(el)
      // Only include visible, non-zero-size elements
      if (rect.width > 0 && rect.height > 0) {
        focusable.push({ id: el.id || '', rect, element: el })
      }
    }
  }

  return focusable
}

/**
 * Initialize spatial navigation system
 * Call once on app startup
 */
export function initSpatialNavigation(): void {
  document.addEventListener('keydown', (e) => {
    if (handleNavigationKey(e)) {
      e.preventDefault()
      e.stopPropagation()
    }
  })

  // Track focus changes
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement) {
      currentFocusedId = e.target.id || null
    }
  })

  document.addEventListener('focusout', () => {
    currentFocusedId = null
  })
}
