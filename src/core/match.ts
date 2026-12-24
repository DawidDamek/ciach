import { centroid, triAt } from './grid.ts'

const SYMMETRIES: ((x: number, y: number, s: number) => [number, number])[] = [
  (x, y) => [x, y],
  (x, y, s) => [s - y, x],
  (x, y, s) => [s - x, s - y],
  (x, y, s) => [y, s - x],
  (x, y, s) => [s - x, y],
  (x, y, s) => [x, s - y],
  (x, y) => [y, x],
  (x, y, s) => [s - y, s - x],
]

function transform(n: number, pattern: Uint8Array, k: number): Uint8Array {
  const out = new Uint8Array(pattern.length)
  for (let t = 0; t < pattern.length; t++) {
    if (!pattern[t]) continue
    const [x, y] = centroid(n, t)
    out[triAt(n, ...SYMMETRIES[k](x, y, 6 * n))] = 1
  }
  return out
}

export interface Comparison {
  match: boolean
  missing: Uint8Array
  extra: Uint8Array
}

export function compare(n: number, sheet: Uint8Array, target: Uint8Array): Comparison {
  let best: Comparison | null = null
  let bestCount = Infinity
  for (let k = 0; k < SYMMETRIES.length; k++) {
    const goal = transform(n, target, k)
    const missing = new Uint8Array(goal.length)
    const extra = new Uint8Array(goal.length)
    let count = 0
    for (let t = 0; t < goal.length; t++) {
      if (goal[t] === sheet[t]) continue
      count++
      if (goal[t]) missing[t] = 1
      else extra[t] = 1
    }
    if (count < bestCount) {
      bestCount = count
      best = { match: count === 0, missing, extra }
    }
  }
  return best!
}
