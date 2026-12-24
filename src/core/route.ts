import { type Vertex, STEPS } from './grid.ts'
import { canStep, inGrid, isBoundary } from './paper.ts'

export const same = (a: Vertex, b: Vertex) => a[0] === b[0] && a[1] === b[1]

export function isComplete(n: number, region: Uint8Array, path: readonly Vertex[]): boolean {
  return path.length > 1 && isBoundary(n, region, path[path.length - 1])
}

export function follow(
  n: number,
  region: Uint8Array,
  start: readonly Vertex[],
  [x, y]: Vertex,
  slack = 0,
): Vertex[] {
  const path = [...start]
  const distance = (v: Vertex) => Math.hypot(v[0] - x, v[1] - y)
  for (;;) {
    const at = path[path.length - 1]
    if (isComplete(n, region, path)) return path
    let best: Vertex | null = null
    let bestDistance = distance(at) - slack
    for (const [dx, dy] of STEPS) {
      const v: Vertex = [at[0] + dx, at[1] + dy]
      if (!inGrid(n, v[0], v[1]) || path.some((p) => same(p, v)) || !canStep(n, region, at, v)) continue
      if (distance(v) < bestDistance) {
        bestDistance = distance(v)
        best = v
      }
    }
    if (!best) return path
    path.push(best)
  }
}

export function drag(
  n: number,
  region: Uint8Array,
  path: readonly Vertex[],
  target: Vertex,
): Vertex[] {
  const slack = 0.2
  const distance = (v: Vertex) => Math.hypot(v[0] - target[0], v[1] - target[1])
  let trail = [...path]
  for (;;) {
    const ahead = follow(n, region, trail, target, slack)
    const back = trail[trail.length - 2]
    const step = ahead[trail.length]
    const retreat =
      back &&
      distance(back) < distance(trail[trail.length - 1]) - slack &&
      (!step || distance(back) < distance(step))
    if (!retreat) return ahead
    trail = trail.slice(0, -1)
  }
}

export function nextStart(starts: readonly Vertex[], from: Vertex, [dx, dy]: Vertex): Vertex {
  let best = from
  let bestCost = Infinity
  for (const v of starts) {
    const along = (v[0] - from[0]) * dx + (v[1] - from[1]) * dy
    const across = Math.abs((v[0] - from[0]) * dy) + Math.abs((v[1] - from[1]) * dx)
    if (along <= 0) continue
    const cost = along + 2 * across
    if (cost < bestCost) {
      bestCost = cost
      best = v
    }
  }
  return best
}

export function corners(path: readonly Vertex[]): Vertex[] {
  return path.filter((v, i) => {
    const a = path[i - 1]
    const b = path[i + 1]
    return !a || !b || v[0] - a[0] !== b[0] - v[0] || v[1] - a[1] !== b[1] - v[1]
  })
}
