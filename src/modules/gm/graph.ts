/**
 * Cycle-safe branching story map graph for the Seven `gm` module.
 *
 * Weaver Care invariant: persists only sanitized IDs, short labels, enums, tags,
 * timestamps, and numeric scores — never raw user messages or prose transcripts.
 */

export const NODE_KINDS = ['scene', 'decision', 'checkpoint', 'milestone', 'encounter', 'ending'] as const
export type NodeKind = (typeof NODE_KINDS)[number]

export const NODE_STATUSES = ['open', 'active', 'resolved', 'abandoned'] as const
export type NodeStatus = (typeof NODE_STATUSES)[number]

export interface StoryNode {
  id: string
  label: string
  kind: NodeKind
  status: NodeStatus
  tension?: number
  tags: string[]
  createdAt: number
  updatedAt: number
}

export interface StoryEdge {
  from: string
  to: string
  label: string
  weight?: number
}

export interface StoryMapState {
  version: 1
  rootId: string | null
  nodes: StoryNode[]
  edges: StoryEdge[]
}

export interface AddNodeInput {
  id?: string
  label: string
  kind?: NodeKind
  status?: NodeStatus
  tension?: number
  tags?: string[]
  isRoot?: boolean
  update?: boolean
  now?: number
}

export interface LinkNodesInput {
  from: string
  to: string
  label?: string
  weight?: number
  rejectCycle?: boolean
}

export interface BranchPoint {
  id: string
  label: string
  outDegree: number
}

export interface MapReport {
  rootId: string | null
  nodeCount: number
  edgeCount: number
  statusCounts: Record<NodeStatus, number>
  reachableIds: string[]
  unreachableIds: string[]
  unresolvedIds: string[]
  deadEndIds: string[]
  endingIds: string[]
  branchPoints: BranchPoint[]
  cycles: string[][]
  hasCycles: boolean
  maxDepth: number
  mermaid: string
  summary: string
}

const MAX_NODES = 500
const MAX_EDGES = 1500
const MAX_ID_LEN = 40
const MAX_LABEL_LEN = 64
const MAX_TAG_LEN = 24
const MAX_TAGS = 8

export function createEmptyMap(): StoryMapState {
  return {
    version: 1,
    rootId: null,
    nodes: [],
    edges: []
  }
}

/**
 * Sanitize a node ID into a safe, deterministic lowercase slug.
 */
export function sanitizeId(raw: string): string {
  const cleaned = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, MAX_ID_LEN)
  return cleaned
}

/**
 * Sanitize a short label so no control characters, multi-line raw transcripts,
 * or oversized text are persisted in story-map state.
 */
export function sanitizeLabel(raw: string, maxLen = MAX_LABEL_LEN): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/["`<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.slice(0, Math.max(1, maxLen)).trim()
}

function sanitizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of tags) {
    if (typeof item !== 'string') continue
    const tag = sanitizeId(item).slice(0, MAX_TAG_LEN)
    if (!tag || seen.has(tag)) continue
    seen.add(tag)
    out.push(tag)
    if (out.length >= MAX_TAGS) break
  }
  return out
}

function clampScore(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000
}

function normalizeKind(raw: unknown): NodeKind {
  return typeof raw === 'string' && (NODE_KINDS as readonly string[]).includes(raw) ? (raw as NodeKind) : 'scene'
}

function normalizeStatus(raw: unknown): NodeStatus {
  return typeof raw === 'string' && (NODE_STATUSES as readonly string[]).includes(raw) ? (raw as NodeStatus) : 'open'
}

/**
 * Normalize/validate untrusted persisted state into a clean StoryMapState.
 */
export function cleanStoryMap(raw: unknown): StoryMapState {
  if (!raw || typeof raw !== 'object') return createEmptyMap()
  const obj = raw as Record<string, unknown>
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : []
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : []

  const nodeMap = new Map<string, StoryNode>()
  for (const item of rawNodes) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const id = sanitizeId(typeof r.id === 'string' ? r.id : '')
    const label = sanitizeLabel(typeof r.label === 'string' ? r.label : id)
    if (!id || !label || nodeMap.has(id)) continue
    const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0
    const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : createdAt
    const tension = clampScore(r.tension)
    const node: StoryNode = {
      id,
      label,
      kind: normalizeKind(r.kind),
      status: normalizeStatus(r.status),
      tags: sanitizeTags(r.tags),
      createdAt,
      updatedAt,
      ...(tension !== undefined ? { tension } : {})
    }
    nodeMap.set(id, node)
    if (nodeMap.size >= MAX_NODES) break
  }

  const edges: StoryEdge[] = []
  const edgeKeys = new Set<string>()
  for (const item of rawEdges) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const from = sanitizeId(typeof r.from === 'string' ? r.from : '')
    const to = sanitizeId(typeof r.to === 'string' ? r.to : '')
    const label = sanitizeLabel(typeof r.label === 'string' ? r.label : 'leads to') || 'leads to'
    if (!from || !to || !nodeMap.has(from) || !nodeMap.has(to)) continue
    const key = `${from}\0${to}\0${label.toLowerCase()}`
    if (edgeKeys.has(key)) continue
    edgeKeys.add(key)
    const weight = typeof r.weight === 'number' && Number.isFinite(r.weight) ? r.weight : undefined
    edges.push({ from, to, label, ...(weight !== undefined ? { weight } : {}) })
    if (edges.length >= MAX_EDGES) break
  }

  const rawRoot = typeof obj.rootId === 'string' ? sanitizeId(obj.rootId) : ''
  const rootId = rawRoot && nodeMap.has(rawRoot) ? rawRoot : ([...nodeMap.keys()][0] ?? null)

  return {
    version: 1,
    rootId,
    nodes: [...nodeMap.values()],
    edges
  }
}

function uniqueId(existing: Set<string>, preferred: string): string {
  const base = sanitizeId(preferred) || 'node'
  if (!existing.has(base)) return base
  for (let i = 2; i < 10000; i++) {
    const suffix = `-${i}`
    const candidate = `${base.slice(0, MAX_ID_LEN - suffix.length)}${suffix}`
    if (!existing.has(candidate)) return candidate
  }
  throw new Error('Story map could not allocate a unique node id.')
}

/**
 * Add a node to the branching story map (or update an existing node when update=true).
 */
export function addNode(
  map: StoryMapState,
  input: AddNodeInput
): { map: StoryMapState; node: StoryNode; created: boolean } {
  const label = sanitizeLabel(input.label)
  if (!label) {
    throw new Error('Node label is required and must contain visible characters.')
  }

  const now = typeof input.now === 'number' && Number.isFinite(input.now) ? input.now : Date.now()
  const existingIds = new Set(map.nodes.map((n) => n.id))
  const requestedId = input.id !== undefined ? sanitizeId(input.id) : ''

  if (input.id !== undefined && !requestedId) {
    throw new Error(`Invalid node id "${input.id}". Use letters, numbers, "-" or "_".`)
  }

  const existingIndex = requestedId ? map.nodes.findIndex((n) => n.id === requestedId) : -1
  if (existingIndex !== -1) {
    if (!input.update) {
      throw new Error(`Node "${requestedId}" already exists. Pass update=true to modify it or pick a new id.`)
    }
    const prev = map.nodes[existingIndex]
    const tension = input.tension !== undefined ? clampScore(input.tension) : prev.tension
    const updated: StoryNode = {
      ...prev,
      label,
      kind: input.kind ? normalizeKind(input.kind) : prev.kind,
      status: input.status ? normalizeStatus(input.status) : prev.status,
      tags: input.tags !== undefined ? sanitizeTags(input.tags) : prev.tags,
      updatedAt: now,
      ...(tension !== undefined ? { tension } : {})
    }
    if (tension === undefined) delete updated.tension
    const nextNodes = map.nodes.slice()
    nextNodes[existingIndex] = updated
    return {
      map: {
        ...map,
        rootId: input.isRoot ? updated.id : map.rootId,
        nodes: nextNodes
      },
      node: updated,
      created: false
    }
  }

  if (map.nodes.length >= MAX_NODES) {
    throw new Error(`Story map reached the maximum of ${MAX_NODES} nodes.`)
  }

  const id = requestedId || uniqueId(existingIds, label)
  const tension = clampScore(input.tension)
  const node: StoryNode = {
    id,
    label,
    kind: normalizeKind(input.kind),
    status: normalizeStatus(input.status),
    tags: sanitizeTags(input.tags),
    createdAt: now,
    updatedAt: now,
    ...(tension !== undefined ? { tension } : {})
  }

  const nextRootId = input.isRoot || !map.rootId ? id : map.rootId
  return {
    map: {
      ...map,
      rootId: nextRootId,
      nodes: [...map.nodes, node]
    },
    node,
    created: true
  }
}

/**
 * Update a node's status without modifying its edges.
 */
export function resolveNode(
  map: StoryMapState,
  nodeId: string,
  status: NodeStatus = 'resolved',
  now = Date.now()
): { map: StoryMapState; node: StoryNode } {
  const id = sanitizeId(nodeId)
  const idx = map.nodes.findIndex((n) => n.id === id)
  if (idx === -1) {
    throw new Error(`Node "${nodeId}" does not exist in the story map.`)
  }
  const updated: StoryNode = {
    ...map.nodes[idx],
    status: normalizeStatus(status),
    updatedAt: now
  }
  const nextNodes = map.nodes.slice()
  nextNodes[idx] = updated
  return {
    map: { ...map, nodes: nextNodes },
    node: updated
  }
}

/**
 * Build an adjacency map (from -> target ids) in deterministic order.
 */
function buildAdjacency(nodes: readonly StoryNode[], edges: readonly StoryEdge[]): Map<string, string[]> {
  const adj = new Map<string, string[]>()
  for (const n of nodes) adj.set(n.id, [])
  for (const e of edges) {
    const list = adj.get(e.from)
    if (list) list.push(e.to)
  }
  return adj
}

/**
 * Iterative BFS check for whether `target` is reachable from `start` (cycle-safe).
 * Returns the shortest path `[start, ..., target]` or null if unreachable.
 */
export function findPath(map: StoryMapState, startId: string, targetId: string): string[] | null {
  const adj = buildAdjacency(map.nodes, map.edges)
  if (!adj.has(startId) || !adj.has(targetId)) return null
  if (startId === targetId) return [startId]

  const visited = new Set<string>([startId])
  const parent = new Map<string, string>()
  const queue: string[] = [startId]
  let head = 0

  while (head < queue.length) {
    const current = queue[head++]
    for (const next of adj.get(current) ?? []) {
      if (next === targetId) {
        const path: string[] = [targetId]
        let cursor: string | undefined = current
        while (cursor !== undefined) {
          path.push(cursor)
          cursor = parent.get(cursor)
        }
        path.reverse()
        return path
      }
      if (!visited.has(next)) {
        visited.add(next)
        parent.set(next, current)
        queue.push(next)
      }
    }
  }
  return null
}

/**
 * Link two existing nodes in the story map.
 * Always cycle-safe: detects whether the new edge introduces a cycle and either
 * records `createsCycle: true` or rejects when `rejectCycle: true`.
 */
export function linkNodes(
  map: StoryMapState,
  input: LinkNodesInput
): { map: StoryMapState; edge: StoryEdge; createsCycle: boolean; cyclePath: string[] | null } {
  const from = sanitizeId(input.from)
  const to = sanitizeId(input.to)
  const nodeIds = new Set(map.nodes.map((n) => n.id))

  if (!nodeIds.has(from)) {
    throw new Error(`Source node "${input.from}" does not exist. Add it with add_node first.`)
  }
  if (!nodeIds.has(to)) {
    throw new Error(`Target node "${input.to}" does not exist. Add it with add_node first.`)
  }

  const label = sanitizeLabel(input.label ?? 'leads to') || 'leads to'
  const weight = typeof input.weight === 'number' && Number.isFinite(input.weight) ? input.weight : undefined

  // Cycle detection: adding from -> to forms a cycle iff `from` is already reachable from `to`
  const backPath = from === to ? [from] : findPath(map, to, from)
  const cyclePath = backPath ? [from, ...backPath] : null
  const createsCycle = cyclePath !== null

  if (createsCycle && input.rejectCycle) {
    throw new Error(`Linking "${from}" -> "${to}" would create a cycle (${cyclePath.join(' -> ')}).`)
  }

  const existingIdx = map.edges.findIndex(
    (e) => e.from === from && e.to === to && e.label.toLowerCase() === label.toLowerCase()
  )
  const edge: StoryEdge = { from, to, label, ...(weight !== undefined ? { weight } : {}) }

  if (existingIdx !== -1) {
    const nextEdges = map.edges.slice()
    nextEdges[existingIdx] = edge
    return { map: { ...map, edges: nextEdges }, edge, createsCycle, cyclePath }
  }

  if (map.edges.length >= MAX_EDGES) {
    throw new Error(`Story map reached the maximum of ${MAX_EDGES} edges.`)
  }

  return {
    map: { ...map, edges: [...map.edges, edge] },
    edge,
    createsCycle,
    cyclePath
  }
}

/**
 * Iterative 3-color DFS cycle detection — strictly O(V + E), never overflows stack
 * and never loops infinitely on arbitrary cyclic graphs (including self-loops).
 */
export function detectCycles(map: StoryMapState): string[][] {
  const adj = buildAdjacency(map.nodes, map.edges)
  // 0 = unvisited, 1 = on current DFS path, 2 = fully explored
  const color = new Map<string, number>()
  for (const n of map.nodes) color.set(n.id, 0)

  const cycles: string[][] = []
  const seenSignatures = new Set<string>()

  for (const startNode of map.nodes) {
    if (color.get(startNode.id) !== 0) continue

    const path: string[] = [startNode.id]
    const stack: { id: string; nextIdx: number }[] = [{ id: startNode.id, nextIdx: 0 }]
    color.set(startNode.id, 1)

    while (stack.length > 0) {
      const top = stack[stack.length - 1]
      const neighbors = adj.get(top.id) ?? []

      if (top.nextIdx >= neighbors.length) {
        color.set(top.id, 2)
        stack.pop()
        path.pop()
        continue
      }

      const next = neighbors[top.nextIdx++]
      const nextColor = color.get(next) ?? 0

      if (nextColor === 1) {
        const startIdx = path.indexOf(next)
        if (startIdx !== -1) {
          const cycle = [...path.slice(startIdx), next]
          const sig = canonicalCycleSignature(cycle)
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig)
            cycles.push(cycle)
          }
        }
      } else if (nextColor === 0) {
        color.set(next, 1)
        path.push(next)
        stack.push({ id: next, nextIdx: 0 })
      }
    }
  }

  return cycles
}

function canonicalCycleSignature(cycle: readonly string[]): string {
  // Cycle has form [a, b, c, a]; rotate core [a, b, c] to start at lexicographically smallest id
  const core = cycle.length > 1 && cycle[0] === cycle[cycle.length - 1] ? cycle.slice(0, -1) : [...cycle]
  if (core.length <= 1) return core.join('->')
  let best = 0
  for (let i = 1; i < core.length; i++) {
    if (core[i] < core[best]) best = i
  }
  return [...core.slice(best), ...core.slice(0, best)].join('->')
}

function renderMermaid(map: StoryMapState): string {
  if (map.nodes.length === 0) return 'flowchart LR\n  empty["(no nodes)"]'
  const lines: string[] = ['flowchart LR']
  for (const n of map.nodes) {
    const safeId = n.id.replace(/[^a-zA-Z0-9_]/g, '_')
    const safeLabel = n.label.replace(/"/g, "'")
    const tag = n.status === 'resolved' ? ' [done]' : n.status === 'active' ? ' [*]' : ''
    lines.push(`  ${safeId}["${safeLabel}${tag}"]`)
  }
  for (const e of map.edges) {
    const fromId = e.from.replace(/[^a-zA-Z0-9_]/g, '_')
    const toId = e.to.replace(/[^a-zA-Z0-9_]/g, '_')
    const safeEdge = e.label.replace(/"/g, "'")
    lines.push(`  ${fromId} -->|"${safeEdge}"| ${toId}`)
  }
  return lines.join('\n')
}

/**
 * Produce a complete, cycle-safe structural report of the branching story map.
 */
export function buildMapReport(map: StoryMapState, startId?: string): MapReport {
  const byId = new Map(map.nodes.map((n) => [n.id, n]))
  const adj = buildAdjacency(map.nodes, map.edges)
  const requestedStart = startId ? sanitizeId(startId) : null
  const effectiveRoot =
    requestedStart && byId.has(requestedStart)
      ? requestedStart
      : map.rootId && byId.has(map.rootId)
        ? map.rootId
        : (map.nodes[0]?.id ?? null)

  const statusCounts: Record<NodeStatus, number> = {
    open: 0,
    active: 0,
    resolved: 0,
    abandoned: 0
  }
  for (const n of map.nodes) {
    statusCounts[n.status] += 1
  }

  // Cycle-safe BFS reachability & shortest-path depth from effectiveRoot
  const reachableIds: string[] = []
  const depthById = new Map<string, number>()
  let maxDepth = 0

  if (effectiveRoot) {
    const queue: string[] = [effectiveRoot]
    depthById.set(effectiveRoot, 0)
    let head = 0
    while (head < queue.length) {
      const id = queue[head++]
      reachableIds.push(id)
      const depth = depthById.get(id) ?? 0
      if (depth > maxDepth) maxDepth = depth
      for (const next of adj.get(id) ?? []) {
        if (!depthById.has(next)) {
          depthById.set(next, depth + 1)
          queue.push(next)
        }
      }
    }
  }

  const reachableSet = new Set(reachableIds)
  const unreachableIds = map.nodes.filter((n) => !reachableSet.has(n.id)).map((n) => n.id)
  const unresolvedIds = map.nodes.filter((n) => n.status === 'open' || n.status === 'active').map((n) => n.id)

  const deadEndIds: string[] = []
  const endingIds: string[] = []
  const branchPoints: BranchPoint[] = []

  for (const n of map.nodes) {
    const out = adj.get(n.id) ?? []
    if (out.length >= 2) {
      branchPoints.push({ id: n.id, label: n.label, outDegree: out.length })
    }
    if (n.kind === 'ending' || (out.length === 0 && n.status === 'resolved')) {
      endingIds.push(n.id)
    } else if (out.length === 0 && (n.status === 'open' || n.status === 'active')) {
      deadEndIds.push(n.id)
    }
  }

  const cycles = detectCycles(map)
  const hasCycles = cycles.length > 0
  const mermaid = renderMermaid(map)

  const summaryLines = [
    `Story map: ${map.nodes.length} node(s), ${map.edges.length} link(s), root: ${effectiveRoot ?? '(none)'}, max depth: ${maxDepth}.`,
    `Status: ${statusCounts.active} active, ${statusCounts.open} open, ${statusCounts.resolved} resolved, ${statusCounts.abandoned} abandoned.`,
    branchPoints.length ? `Branch points (${branchPoints.length}): ${branchPoints.map((b) => `${b.id}(${b.outDegree})`).join(', ')}.` : '',
    deadEndIds.length ? `Unresolved dead ends (${deadEndIds.length}): ${deadEndIds.join(', ')}.` : '',
    unreachableIds.length ? `Unreachable nodes (${unreachableIds.length}): ${unreachableIds.join(', ')}.` : '',
    hasCycles ? `Cycles detected (${cycles.length}): ${cycles.map((c) => c.join(' -> ')).join('; ')}.` : 'Cycles: none (acyclic).'
  ].filter(Boolean)

  return {
    rootId: effectiveRoot,
    nodeCount: map.nodes.length,
    edgeCount: map.edges.length,
    statusCounts,
    reachableIds,
    unreachableIds,
    unresolvedIds,
    deadEndIds,
    endingIds,
    branchPoints,
    cycles,
    hasCycles,
    maxDepth,
    mermaid,
    summary: summaryLines.join('\n')
  }
}
