import { type Axis, type Vertex, area, components, edgePairs } from './grid.ts'
import { type Paper, createPaper, fold, foldAxes, footprint, isBoundary } from './paper.ts'

export interface Plan {
  folds: readonly Axis[]
  cuts: number
}

export function bestPlan(n: number, target: Uint8Array, maxFolds = 4): Plan {
  let best: Plan = { folds: [], cuts: Infinity }
  const visit = (paper: Paper) => {
    const cuts = cutsNeeded(paper, target)
    const better =
      cuts < best.cuts || (cuts === best.cuts && paper.folds.length < best.folds.length)
    if (better) best = { folds: paper.folds, cuts }
    if (paper.folds.length >= maxFolds) return
    for (const axis of foldAxes(paper)) {
      const next = fold(paper, axis)
      if (removedRegion(next, target)) visit(next)
    }
  }
  visit(createPaper(n))
  return best
}

function removedRegion(paper: Paper, target: Uint8Array): Uint8Array | null {
  const state = new Int8Array(target.length).fill(-1)
  for (let t = 0; t < target.length; t++) {
    const p = paper.pos[t]
    if (state[p] === -1) state[p] = target[t]
    else if (state[p] !== target[t]) return null
  }
  return Uint8Array.from(state, (v) => (v === 0 ? 1 : 0))
}

function cutsNeeded(paper: Paper, target: Uint8Array): number {
  const removed = removedRegion(paper, target)
  if (!removed) return Infinity
  const { n } = paper
  const whole = footprint(paper)
  const kept = whole.map((v, t) => (v && !removed[t] ? 1 : 0))
  if (area(removed) >= area(kept)) return Infinity
  let total = 0
  for (const piece of components(n, removed)) {
    const chains = interfaceChains(n, whole, piece, kept)
    if (!chains) return Infinity
    total += chains
  }
  return total
}

function interfaceChains(
  n: number,
  whole: Uint8Array,
  piece: Uint8Array,
  kept: Uint8Array,
): number | null {
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    const p = parent.get(k) ?? k
    return p === k ? k : find(p)
  }
  const ends = new Set<string>()
  const separates = (a: Vertex, b: Vertex) =>
    edgePairs(n, a, b).map(([p, q]) =>
      p >= 0 && q >= 0 && ((piece[p] && kept[q]) || (piece[q] && kept[p])) ? 1 : 0,
    )
  const edges: string[] = []
  const add = (a: Vertex, b: Vertex) => {
    const hits = separates(a, b)
    if (!hits.some(Boolean)) return true
    if (!hits.every(Boolean)) return false
    const edge = `e${a}/${b}`
    edges.push(edge)
    parent.set(edge, edge)
    for (const v of [a, b]) {
      if (isBoundary(n, whole, v)) {
        ends.add(edge)
        continue
      }
      const node = `v${v}`
      if (!parent.has(node)) parent.set(node, node)
      parent.set(find(edge), find(node))
    }
    return true
  }
  for (let y = 0; y <= n; y++) {
    for (let x = 0; x <= n; x++) {
      const ok =
        (x === n || add([x, y], [x + 1, y])) &&
        (y === n || add([x, y], [x, y + 1])) &&
        (x === n || y === n || (add([x, y], [x + 1, y + 1]) && add([x + 1, y], [x, y + 1])))
      if (!ok) return null
    }
  }
  const roots = new Set(edges.map(find))
  const anchored = new Set([...ends].map(find))
  return [...roots].every((r) => anchored.has(r)) ? roots.size : null
}
