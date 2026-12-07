// Standalone test for spatialNav - no external test framework required
import { findNearestInDirection, Rect, FocusableElement } from './spatialNav'

const mockDocument = {
  createElement: () => ({ id: '', getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, x: 0, y: 0 }) }),
  body: { querySelectorAll: () => [] },
}

globalThis.document = mockDocument as any

function makeRect(id: string, x: number, y: number, width: number, height: number): Rect {
  return { id, x, y, width, height }
}

function makeEl(id: string, x: number, y: number, width: number, height: number): FocusableElement {
  return { id, rect: makeRect(id, x, y, width, height), element: mockDocument.createElement() as any }
}

let passCount = 0
let failCount = 0

function assert(condition: boolean, msg: string) {
  if (condition) {
    passCount++
    console.log(`✓ ${msg}`)
  } else {
    failCount++
    console.log(`✗ ${msg}`)
  }
}

// Test 1: finds element above (up)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'up')
  assert(nearest?.id === 'top', 'finds element above (up)')
}

// Test 2: finds element below (down)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'down')
  assert(nearest?.id === 'bottom', 'finds element below (down)')
}

// Test 3: finds element to the left (left)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'left')
  assert(nearest?.id === 'left', 'finds element to the left (left)')
}

// Test 4: finds element to the right (right)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'right')
  assert(nearest?.id === 'right', 'finds element to the right (right)')
}

// Test 5: prefers closer candidates
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('far', 100, 500, 50, 50),
    makeEl('near', 100, 150, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'down')
  assert(nearest?.id === 'near', 'prefers closer candidates')
}

// Test 6: handles diagonal candidates correctly - uses same-column elements (dx=0)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('far-diagonal', 100, 300, 50, 50),
    makeEl('near-diagonal', 100, 150, 50, 50),
  ]
  const nearestDown = findNearestInDirection(current, candidates, 'down')
  assert(nearestDown?.id === 'near-diagonal', 'handles diagonal candidates correctly (down)')
}

// Test 6b: diagonal right - uses same-row elements (dy=0)
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('far-diagonal-right', 400, 100, 50, 50),
    makeEl('near-diagonal-right', 180, 100, 50, 50),
  ]
  const nearestRight = findNearestInDirection(current, candidates, 'right')
  assert(nearestRight?.id === 'near-diagonal-right', 'handles diagonal candidates correctly (right)')
}

// Test 7: returns null when no candidates
{
  const current = makeEl('current', 100, 100, 50, 50)
  const result = findNearestInDirection(current, [], 'up')
  assert(result === null, 'returns null when no candidates')
}

// Test 8: ignores elements in wrong direction when direction is specified
{
  const current = makeEl('current', 100, 100, 50, 50)
  const candidates = [
    makeEl('behind', 100, 200, 50, 50),
    makeEl('far-behind', 100, 500, 50, 50),
  ]
  const nearest = findNearestInDirection(current, candidates, 'up')
  assert(nearest === null, 'ignores elements in wrong direction when direction is specified')
}

console.log(`\nResults: ${passCount} passed, ${failCount} failed`)

if (failCount > 0) {
  process.exit(1)
}
