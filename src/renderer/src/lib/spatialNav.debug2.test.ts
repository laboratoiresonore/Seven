// Debug diagonal down test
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

console.log("=== Test diagonal down ===")
const current = makeEl('current', 100, 100, 50, 50)
console.log("Current center:", { x: 125, y: 125 })
console.log("Perpendicular tolerance:", Math.max(50, 50) / 2, "= 25")
const candidates = [
  makeEl('far-diagonal', 200, 200, 50, 50),
  makeEl('near-diagonal', 150, 120, 50, 50),
]

candidates.forEach(c => {
  const cx = c.rect.x + c.rect.width / 2
  const cy = c.rect.y + c.rect.height / 2
  const dx = cx - 125
  const dy = cy - 125
  const perpendicularTolerance = 25
  const inDirection = dy > 0 && Math.abs(dx) <= perpendicularTolerance
  console.log(`Candidate ${c.id}: center=(${cx},${cy}), dx=${dx}, dy=${dy}`)
  console.log(`  dy > 0? ${dy > 0}, Math.abs(dx) <= ${perpendicularTolerance}? ${Math.abs(dx) <= perpendicularTolerance}`)
  console.log(`  inDirection: ${inDirection}`)
})

const nearestDown = findNearestInDirection(current, candidates, 'down')
console.log(`Result: ${nearestDown?.id}`)
console.log("Expected: near-diagonal (dy=120-125=-5? No wait, near-diagonal is at y=120 which is above current y=100+25=125)")
