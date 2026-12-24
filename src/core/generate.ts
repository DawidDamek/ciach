import { type Axis, type Vertex, STEPS, area, triCount } from './grid.ts'
import {
  type Paper,
  canStep,
  createPaper,
  cut,
  cutStarts,
  fold,
  foldAxes,
  footprint,
  inGrid,
  isBoundary,
  silhouette,
} from './paper.ts'
import type { Recipe } from './recipe.ts'
import { bestPlan } from './solve.ts'

export type Rng = () => number

export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]

function randomPath(n: number, region: Uint8Array, rng: Rng): Vertex[] | null {
  const starts = cutStarts(n, region)
  if (!starts.length) return null
  const path: Vertex[] = [pick(rng, starts)]
  let heading = -1
  while (path.length < 14) {
    const at = path[path.length - 1]
    const options = STEPS.map(([dx, dy], i) => ({ i, v: [at[0] + dx, at[1] + dy] as Vertex })).filter(
      ({ i, v }) =>
        inGrid(n, v[0], v[1]) &&
        (heading < 0 || (i - heading + 8) % 8 !== 4) &&
        !path.some((p) => p[0] === v[0] && p[1] === v[1]) &&
        canStep(n, region, at, v),
    )
    if (!options.length) return null
    const straight = options.find(({ i }) => i === heading)
    const next = straight && rng() < 0.45 ? straight : pick(rng, options)
    heading = next.i
    path.push(next.v)
    if (isBoundary(n, region, next.v)) return path
  }
  return null
}

export interface Shape {
  n: number
  folds: number | Axis[]
  cuts: number
}

export function generate({ n, folds, cuts }: Shape, rng: Rng): { recipe: Recipe; target: Uint8Array } {
  for (;;) {
    let paper: Paper = createPaper(n)
    if (typeof folds === 'number') {
      while (paper.folds.length < folds) paper = fold(paper, pick(rng, foldAxes(paper)))
    } else {
      paper = folds.reduce<Paper>(fold, paper)
    }
    const usedFolds = [...paper.folds]
    const size = area(footprint(paper))
    const paths: Vertex[][] = []
    for (let tries = 0; tries < 60 && paths.length < cuts; tries++) {
      const path = randomPath(n, silhouette(paper), rng)
      if (!path) continue
      const result = cut(paper, path)
      if (!result.ok) continue
      const share = area(result.piece) / size
      if (share < 0.06 || share > 0.3) continue
      paper = result.paper
      paths.push(path)
    }
    if (paths.length < cuts) continue
    const left = area(paper.present) / triCount(n)
    if (left < 0.42 || left > 0.86) continue
    const best = bestPlan(n, paper.present)
    if (best.cuts !== cuts || best.folds.length !== usedFolds.length) continue
    return { recipe: { n, folds: usedFolds, cuts: paths }, target: paper.present }
  }
}

export function dailySeed(date: Date): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}

export function daily(date: Date) {
  const rng = seeded(dailySeed(date))
  const weekday = (date.getDay() + 6) % 7
  const shape: Shape = {
    n: 8,
    folds: weekday < 2 ? 2 : 3,
    cuts: weekday < 1 ? 1 : weekday < 5 ? 2 : 3,
  }
  return generate(shape, rng)
}
