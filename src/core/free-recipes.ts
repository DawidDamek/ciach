import { type Point, freeCut, freePaper } from './freehand.ts'
import type { Axis } from './grid.ts'
import { type Paper, fold } from './paper.ts'

export interface FreeRecipe {
  id: string
  pl: string
  en: string
  folds: Axis[]
  cuts: Point[][]
}

const V: Axis = { kind: 'v', c: 4 }
const H: Axis = { kind: 'h', c: 4 }

function spline(points: Point[], steps = 8): Point[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]
  const out: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      out.push(
        [0, 1].map(
          (j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
        ) as Point,
      )
    }
  }
  return [...out, points[points.length - 1]]
}

const line = (...runs: Point[][]): Point[] => runs.flatMap((run) => spline(run))

const range = (from: number, to: number, count = 40) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)

const polar = (angle: number, r: number): Point => [4 - r * Math.sin(angle), 4 - r * Math.cos(angle)]

function camomileCuts(): Point[][] {
  const quarter = Math.PI / 4
  const arc = (r: (a: number) => number) => range(-0.03, quarter + 0.03).map((a) => polar(a, r(a)))
  return [
    arc((a) => 2.95 + 0.95 * Math.abs(Math.cos(4 * a)) ** 0.8),
    [[4.05, 2.4], ...range(0, 1).map((s): Point => [4 - 1.15 * s * Math.sqrt(1 - s), 2.4 - 1.6 * s]), [4.05, 0.8]],
    [
      polar(quarter + 0.05, 1.65),
      ...range(0, 1).map((s): Point => {
        const [x, y] = polar(quarter, 1.65 + 1.3 * s)
        const w = 0.3 * Math.sin(Math.PI * s) * Math.SQRT1_2
        return [x + w, y - w]
      }),
      polar(quarter + 0.05, 2.95),
    ],
    arc((a) => 0.95 - 0.3 * Math.abs(Math.sin(4 * a))),
  ]
}

const vein = (y: number, reach: number): Point[] =>
  line(
    [[4.06, y], [3.3, y - 0.55], [4 - reach, y - 0.85]],
    [[4 - reach, y - 0.85], [3.2, y - 0.2], [4.06, y + 0.42]],
  )

export const FREE_RECIPES: FreeRecipe[] = [
  {
    id: 'heart',
    pl: 'Serce w sercu',
    en: 'Heart in a heart',
    folds: [V],
    cuts: [
      line([[4.06, 1.7], [3.5, 0.75], [2.3, 0.25], [0.9, 0.75], [0.15, 1.9], [-0.06, 2.9]]),
      line([[-0.06, 3.1], [0.5, 4.4], [1.7, 5.8], [3.0, 6.9], [4.06, 7.85]]),
      line([[4.06, 3.2], [3.6, 2.45], [2.8, 2.15], [2.0, 2.6], [1.85, 3.5], [2.6, 4.6], [4.06, 5.85]]),
    ],
  },
  {
    id: 'leaf',
    pl: 'Liść',
    en: 'Leaf',
    folds: [V],
    cuts: [
      line([[4.06, 0.05], [3.5, 0.95], [2.4, 2.0], [1.35, 3.2], [0.95, 4.5]], [[0.95, 4.5], [-0.06, 4.5]]),
      line([[0.72, 4.1], [0.95, 4.5], [1.35, 5.6], [2.4, 6.35], [3.65, 6.65]], [[3.65, 6.65], [3.72, 7.3], [3.55, 8.06]]),
      vein(2.8, 1.2),
      vein(4.2, 2.15),
      vein(5.6, 2.0),
    ],
  },
  {
    id: 'butterfly',
    pl: 'Motyl',
    en: 'Butterfly',
    folds: [V],
    cuts: [
      line([[4.06, 2.25], [3.75, 1.95], [2.9, 0.9], [1.5, 0.3], [0.4, 0.7], [-0.06, 1.7]]),
      line([[-0.06, 2.9], [0.5, 3.75], [1.7, 4.25]], [[1.7, 4.25], [0.7, 4.55], [-0.06, 5.3]]),
      line([[-0.06, 6.0], [0.6, 7.2], [1.8, 7.7], [2.9, 7.1], [3.65, 6.0]], [[3.65, 6.0], [3.8, 6.5], [4.06, 6.75]]),
      line([[4.06, 3.4], [3.1, 2.4], [2.0, 1.55], [1.2, 1.75], [1.2, 2.6], [2.2, 3.3], [4.06, 3.75]]),
      line([[4.06, 4.5], [2.9, 4.8], [1.9, 5.4], [1.5, 6.2], [2.0, 6.7], [2.8, 6.1], [4.06, 5.0]]),
    ],
  },
  {
    id: 'dolls',
    pl: 'Laleczki',
    en: 'Paper dolls',
    folds: [V, { kind: 'v', c: 2 }],
    cuts: [
      line([[2.06, 0.4], [1.5, 0.55], [1.2, 1.1], [1.35, 1.65], [1.72, 1.95]], [[1.72, 1.95], [1.6, 2.2], [1.1, 2.3], [0.5, 2.55], [-0.06, 2.6]]),
      line(
        [[-0.06, 3.1], [0.6, 3.05], [1.25, 2.95]],
        [[1.25, 2.95], [1.35, 3.4], [1.5, 3.85]],
        [[1.5, 3.85], [1.15, 4.7], [0.6, 5.5], [0.25, 6.2]],
        [[0.25, 6.2], [0.75, 6.42], [1.3, 6.35]],
        [[1.3, 6.35], [1.3, 7.3]],
        [[1.3, 7.3], [0.95, 7.5], [0.85, 8.06]],
      ),
      line([[2.06, 6.6], [1.74, 6.7], [1.72, 7.4], [1.74, 8.06]]),
      line([[2.06, 4.75], [1.75, 4.5], [1.45, 4.8], [1.65, 5.3], [2.06, 5.75]]),
    ],
  },
  { id: 'camomile', pl: 'Rumianek', en: 'Camomile', folds: [V, H, { kind: 'd', c: 0 }], cuts: camomileCuts() },
  {
    id: 'roosters',
    pl: 'Koguty',
    en: 'Roosters',
    folds: [V],
    cuts: [
      line(
        [[-0.06, 2.4], [0.1, 1.3], [0.8, 0.5], [1.5, 0.9], [1.7, 2.0], [2.05, 2.75], [2.45, 2.35], [2.55, 1.5]],
        [[2.55, 1.5], [2.4, 0.95], [2.65, 0.7], [2.8, 1.05]],
        [[2.8, 1.05], [2.85, 0.5], [3.1, 0.45], [3.15, 1.0]],
        [[3.15, 1.0], [3.35, 0.65], [3.55, 0.85], [3.45, 1.3]],
        [[3.45, 1.3], [3.85, 1.7]],
        [[3.85, 1.7], [3.4, 1.85]],
        [[3.4, 1.85], [3.6, 2.3], [3.4, 2.5], [3.3, 2.4]],
        [[3.3, 2.4], [3.5, 3.0], [4.06, 3.5]],
      ),
      line([[4.06, 4.5], [3.5, 5.0], [2.75, 5.35]], [[2.75, 5.35], [2.7, 6.9]], [[2.7, 6.9], [4.06, 6.9]]),
      line([[-0.06, 3.7], [0.5, 4.5], [1.3, 5.1], [2.2, 5.4]], [[2.2, 5.4], [2.25, 6.9]], [[2.25, 6.9], [-0.06, 6.9]]),
      line([[-0.06, 2.65], [0.4, 1.9], [0.9, 1.7], [1.15, 2.3]], [[1.15, 2.3], [0.7, 2.4], [-0.06, 3.1]]),
      line([[4.06, 7.3], [3.5, 7.35], [3.2, 8.06]]),
      line([[-0.06, 7.35], [0.5, 7.4], [0.8, 8.06]]),
      line([[1.35, 8.06], [1.6, 7.42], [2.4, 7.42], [2.65, 8.06]]),
    ],
  },
]

export function cookFree({ id, folds, cuts }: FreeRecipe, bend = (p: Point, _i: number, _count: number): Point => p): Uint8Array {
  let paper = folds.reduce<Paper>(fold, freePaper())
  for (const [i, path] of cuts.entries()) {
    const result = freeCut(paper, path.map((p, k) => bend(p, k, path.length)))
    if (!result.ok) throw new Error(`${id}, cut ${i + 1}: ${result.error}`)
    paper = result.paper
  }
  return paper.mask!
}
