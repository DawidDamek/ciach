import {
  type Axis,
  type AxisKind,
  type Vertex,
  STEPS,
  area,
  centroid,
  components,
  edgePairs,
  neighbours,
  pairKey,
  reflect,
  reflectTri,
  side,
  triCount,
  trianglePoints,
  trianglesAround,
} from './grid.ts'

export const MAX_FOLDS = 4

export interface Paper {
  readonly n: number
  readonly present: Uint8Array
  readonly folds: readonly Axis[]
  readonly pos: Int32Array
  readonly z: Int16Array
  readonly flipped: Uint8Array
  readonly mask?: Uint8Array
}

export type CutError = 'open' | 'apart'
export type CutResult =
  | { ok: true; paper: Paper; piece: Uint8Array }
  | { ok: false; error: CutError }

export function createPaper(n: number, present?: Uint8Array, mask?: Uint8Array): Paper {
  const total = triCount(n)
  return {
    n,
    present: present ?? new Uint8Array(total).fill(1),
    folds: [],
    pos: Int32Array.from({ length: total }, (_, i) => i),
    z: new Int16Array(total),
    flipped: new Uint8Array(total),
    mask,
  }
}

export function fold(paper: Paper, axis: Axis): Paper {
  const { n } = paper
  const pos = paper.pos.slice()
  const z = paper.z.slice()
  const flipped = paper.flipped.slice()
  const top = 2 * 2 ** paper.folds.length - 1
  for (let t = 0; t < pos.length; t++) {
    if (!isMoving(n, axis, pos[t])) continue
    pos[t] = reflectTri(n, axis, pos[t])
    z[t] = top - z[t]
    flipped[t] ^= 1
  }
  return { ...paper, folds: [...paper.folds, axis], pos, z, flipped }
}

export function isMoving(n: number, axis: Axis, position: number): boolean {
  const [x, y] = centroid(n, position)
  return side(axis, x, y, 6) > 0
}

export function unfoldOnce(paper: Paper): Paper {
  return paper.folds
    .slice(0, -1)
    .reduce<Paper>(fold, createPaper(paper.n, paper.present, paper.mask))
}

export function footprint(paper: Paper): Uint8Array {
  const out = new Uint8Array(paper.pos.length)
  for (const p of paper.pos) out[p] = 1
  return out
}

export function silhouette(paper: Paper): Uint8Array {
  const out = new Uint8Array(paper.pos.length)
  for (let t = 0; t < out.length; t++) if (paper.present[t]) out[paper.pos[t]] = 1
  return out
}

export function foldAxes(paper: Paper): Axis[] {
  if (paper.folds.length >= MAX_FOLDS) return []
  const { n } = paper
  const area = footprint(paper)
  const cells: number[] = []
  for (let p = 0; p < area.length; p++) if (area[p]) cells.push(p)
  const out: Axis[] = []
  const consider = (kind: AxisKind, from: number, to: number) => {
    for (let c = from; c <= to; c++) {
      const axis = { kind, c }
      const symmetric = cells.every((p) => {
        const r = reflectTri(n, axis, p)
        return r >= 0 && area[r]
      })
      if (symmetric) out.push(axis)
    }
  }
  consider('v', 1, n - 1)
  consider('h', 1, n - 1)
  consider('d', 1 - n, n - 1)
  consider('a', 1, 2 * n - 1)
  return out
}

export function isBoundary(n: number, region: Uint8Array, v: Vertex): boolean {
  let inside = 0
  for (const t of trianglesAround(n, v)) if (t >= 0 && region[t]) inside++
  return inside > 0 && inside < 8
}

export function canStep(n: number, region: Uint8Array, a: Vertex, b: Vertex): boolean {
  return edgePairs(n, a, b).every(([p, q]) => p >= 0 && q >= 0 && region[p] && region[q])
}

export function cutStarts(n: number, region: Uint8Array): Vertex[] {
  const out: Vertex[] = []
  for (let y = 0; y <= n; y++) {
    for (let x = 0; x <= n; x++) {
      const v: Vertex = [x, y]
      if (!isBoundary(n, region, v)) continue
      if (STEPS.some(([dx, dy]) => inGrid(n, x + dx, y + dy) && canStep(n, region, v, [x + dx, y + dy])))
        out.push(v)
    }
  }
  return out
}

export const inGrid = (n: number, x: number, y: number) => x >= 0 && y >= 0 && x <= n && y <= n

export function fallingPiece(n: number, region: Uint8Array, path: readonly Vertex[]): Uint8Array | null {
  const total = triCount(n)
  const blocked = new Set<number>()
  for (let i = 1; i < path.length; i++) {
    if (!canStep(n, region, path[i - 1], path[i])) return null
    for (const [p, q] of edgePairs(n, path[i - 1], path[i])) blocked.add(pairKey(total, p, q))
  }
  const parts = components(n, region, blocked)
  if (parts.length < 2) return null
  const sizes = parts.map(area)
  const keep = sizes.indexOf(Math.max(...sizes))
  const piece = new Uint8Array(total)
  parts.forEach((part, i) => {
    if (i !== keep) part.forEach((v, t) => v && (piece[t] = 1))
  })
  return piece
}

export function cut(paper: Paper, path: readonly Vertex[]): CutResult {
  const piece = fallingPiece(paper.n, silhouette(paper), path)
  if (!piece) return { ok: false, error: 'open' }
  const present = paper.present.slice()
  for (let t = 0; t < present.length; t++) if (piece[paper.pos[t]]) present[t] = 0
  if (components(paper.n, present).length !== 1) return { ok: false, error: 'apart' }
  return { ok: true, paper: { ...paper, present }, piece }
}

export function foldedEdges(paper: Paper): [Vertex, Vertex][] {
  const { n, pos, present } = paper
  const found = new Map<string, [Vertex, Vertex]>()
  for (let t = 0; t < pos.length; t++) {
    if (!present[t]) continue
    for (const m of neighbours(n, t)) {
      if (m < t || !present[m] || pos[m] !== pos[t]) continue
      let edge = sharedEdge(n, t, m)
      let at = t
      for (const axis of paper.folds) {
        if (!isMoving(n, axis, at)) continue
        at = reflectTri(n, axis, at)
        edge = [reflect(axis, ...edge[0]), reflect(axis, ...edge[1])]
      }
      found.set(edge.map(String).sort().join('/'), edge)
    }
  }
  return [...found.values()]
}

function sharedEdge(n: number, a: number, b: number): [Vertex, Vertex] {
  const corners = trianglePoints(n, b).map(String)
  const [p, q] = trianglePoints(n, a).filter((v) => corners.includes(String(v)))
  return [p, q]
}
