export type AxisKind = 'v' | 'h' | 'd' | 'a'

export interface Axis {
  kind: AxisKind
  c: number
}

export type Vertex = readonly [x: number, y: number]

const CENTROID_X = [3, 5, 3, 1]
const CENTROID_Y = [1, 3, 5, 3]

export const triCount = (n: number) => 4 * n * n

export function centroid(n: number, tri: number): [number, number] {
  const cell = tri >> 2
  const q = tri & 3
  return [6 * (cell % n) + CENTROID_X[q], 6 * Math.floor(cell / n) + CENTROID_Y[q]]
}

export function triAt(n: number, X: number, Y: number): number {
  if (X < 0 || Y < 0 || X >= 6 * n || Y >= 6 * n) return -1
  const cx = Math.floor(X / 6)
  const cy = Math.floor(Y / 6)
  const rx = X - 6 * cx
  const ry = Y - 6 * cy
  const q = ry === 1 ? 0 : rx === 5 ? 1 : ry === 5 ? 2 : 3
  return (cy * n + cx) * 4 + q
}

export function tri(n: number, cx: number, cy: number, q: number): number {
  return cx < 0 || cy < 0 || cx >= n || cy >= n ? -1 : (cy * n + cx) * 4 + q
}

export function side(axis: Axis, x: number, y: number, unit = 1): number {
  const c = axis.c * unit
  switch (axis.kind) {
    case 'v':
      return x - c
    case 'h':
      return y - c
    case 'd':
      return y - x - c
    case 'a':
      return x + y - c
  }
}

export function reflect(axis: Axis, x: number, y: number, unit = 1): [number, number] {
  const c = axis.c * unit
  switch (axis.kind) {
    case 'v':
      return [2 * c - x, y]
    case 'h':
      return [x, 2 * c - y]
    case 'd':
      return [y - c, x + c]
    case 'a':
      return [c - y, c - x]
  }
}

export function reflectTri(n: number, axis: Axis, t: number): number {
  const [x, y] = centroid(n, t)
  const [rx, ry] = reflect(axis, x, y, 6)
  return triAt(n, rx, ry)
}

export function neighbours(n: number, t: number): number[] {
  const cell = t >> 2
  const q = t & 3
  const cx = cell % n
  const cy = Math.floor(cell / n)
  const across =
    q === 0
      ? tri(n, cx, cy - 1, 2)
      : q === 1
        ? tri(n, cx + 1, cy, 3)
        : q === 2
          ? tri(n, cx, cy + 1, 0)
          : tri(n, cx - 1, cy, 1)
  const near = [cell * 4 + ((q + 1) & 3), cell * 4 + ((q + 3) & 3)]
  return across < 0 ? near : [across, ...near]
}

const CORNERS: Vertex[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]

export function trianglePoints(n: number, t: number): [Vertex, Vertex, Vertex] {
  const cx = (t >> 2) % n
  const cy = Math.floor((t >> 2) / n)
  const at = ([x, y]: Vertex): Vertex => [cx + x, cy + y]
  const q = t & 3
  return [at(CORNERS[q]), at(CORNERS[(q + 1) & 3]), at([0.5, 0.5])]
}

export function trianglesAround(n: number, [x, y]: Vertex): number[] {
  return [
    tri(n, x - 1, y - 1, 1),
    tri(n, x - 1, y - 1, 2),
    tri(n, x, y - 1, 2),
    tri(n, x, y - 1, 3),
    tri(n, x, y, 3),
    tri(n, x, y, 0),
    tri(n, x - 1, y, 0),
    tri(n, x - 1, y, 1),
  ]
}

export function edgePairs(n: number, a: Vertex, b: Vertex): [number, number][] {
  const x = Math.min(a[0], b[0])
  const y = Math.min(a[1], b[1])
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  if (dy === 0) return [[tri(n, x, y - 1, 2), tri(n, x, y, 0)]]
  if (dx === 0) return [[tri(n, x - 1, y, 1), tri(n, x, y, 3)]]
  const at = (q: number) => tri(n, x, y, q)
  return dx === dy
    ? [
        [at(3), at(0)],
        [at(1), at(2)],
      ]
    : [
        [at(0), at(1)],
        [at(2), at(3)],
      ]
}

export const STEPS: Vertex[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]

export function component(
  n: number,
  region: Uint8Array,
  start: number,
  blocked?: Set<number>,
): Uint8Array {
  const total = triCount(n)
  const seen = new Uint8Array(total)
  const stack = [start]
  seen[start] = 1
  while (stack.length) {
    const t = stack.pop()!
    for (const m of neighbours(n, t)) {
      if (!region[m] || seen[m]) continue
      if (blocked?.has(pairKey(total, t, m))) continue
      seen[m] = 1
      stack.push(m)
    }
  }
  return seen
}

export const pairKey = (total: number, a: number, b: number) =>
  a < b ? a * total + b : b * total + a

export function components(n: number, region: Uint8Array, blocked?: Set<number>): Uint8Array[] {
  const done = new Uint8Array(region.length)
  const out: Uint8Array[] = []
  for (let t = 0; t < region.length; t++) {
    if (!region[t] || done[t]) continue
    const comp = component(n, region, t, blocked)
    for (let i = 0; i < comp.length; i++) if (comp[i]) done[i] = 1
    out.push(comp)
  }
  return out
}

export const area = (region: Uint8Array) => region.reduce((sum, v) => sum + v, 0)
