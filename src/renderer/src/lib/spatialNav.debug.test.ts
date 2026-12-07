// Debug test - print intermediate values
import { findNearestInDirection, Rect, FocusableElement } from './spatialNav'

// Mock document.createElement for Node.js environment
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

// Test 2: finds element below (down)
{
  console.log("=== Test 2: finds element below (down) ===")
  const current = makeEl('current', 100, 100, 50, 50)
  console.log("Current center:", { x: current.rect.x + current.rect.width / 2, y: current.rect.y + current.rect.height / 2 })
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  
  candidates.forEach(c => {
    const cx = c.rect.x + c.rect.width / 2
    const cy = c.rect.y + c.rect.height / 2
    const dx = cx - (current.rect.x + current.rect.width / 2)
    const dy = cy - (current.rect.y + current.rect.height / 2)
    console.log(`Candidate ${c.id}: center=(${cx},${cy}), dx=${dx}, dy=${dy}`)
    console.log(`  dy <= -${current.rect.height}? ${dy <= -current.rect.height}`)
    console.log(`  dy >= ${current.rect.height}? ${dy >= current.rect.height}`)
  })
  
  const nearest = findNearestInDirection(current, candidates, 'down')
  console.log(`Result: ${nearest?.id}`)
}

// Test 3: finds element to the left (left)
{
  console.log("\n=== Test 3: finds element to the left (left) ===")
  const current = makeEl('current', 100, 100, 50, 50)
  console.log("Current center:", { x: current.rect.x + current.rect.width / 2, y: current.rect.y + current.rect.height / 2 })
  const candidates = [
    makeEl('top', 100, 30, 50, 50),
    makeEl('bottom', 100, 200, 50, 50),
    makeEl('left', 30, 100, 50, 50),
    makeEl('right', 200, 100, 50, 50),
  ]
  
  candidates.forEach(c => {
    const cx = c.rect.x + c.rect.width / 2
    const cy = c.rect.y + c.rect.height / 2
    const dx = cx - (current.rect.x + current.rect.width / 2)
    const dy = cy - (current.rect.y + current.rect.height / 2)
    console.log(`Candidate ${c.id}: center=(${cx},${cy}), dx=${dx}, dy=${dy}`)
    console.log(`  dx >= ${current.rect.width}? ${dx >= current.rect.width}`)
    console.log(`  dx <= -${current.rect.width}? ${dx <= -current.rect.width}`)
  })
  
  const nearest = findNearestInDirection(current, candidates, 'left')
  console.log(`Result: ${nearest?.id}`)
}
