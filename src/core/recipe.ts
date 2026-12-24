import type { Axis, AxisKind, Vertex } from './grid.ts'
import { type Paper, createPaper, cut, fold } from './paper.ts'

export interface Recipe {
  n: number
  folds: Axis[]
  cuts: Vertex[][]
}

export function parseRecipe(text: string): Recipe {
  const [n, folds, cuts] = text.split('|')
  return {
    n: Number(n),
    folds: folds
      .split(' ')
      .filter(Boolean)
      .map((f) => ({ kind: f[0] as AxisKind, c: Number(f.slice(1)) })),
    cuts: cuts.split(';').map((c) =>
      c.split(' ').map((v): Vertex => {
        const [x, y] = v.split(',').map(Number)
        return [x, y]
      }),
    ),
  }
}

export function formatRecipe({ n, folds, cuts }: Recipe): string {
  return [
    n,
    folds.map((f) => f.kind + f.c).join(' '),
    cuts.map((c) => c.map((v) => v.join(',')).join(' ')).join(';'),
  ].join('|')
}

export function cook({ n, folds, cuts }: Recipe): Paper {
  let paper = folds.reduce<Paper>(fold, createPaper(n))
  for (const path of cuts) {
    const result = cut(paper, path)
    if (!result.ok) throw new Error(`Cut ${JSON.stringify(path)} failed: ${result.error}`)
    paper = result.paper
  }
  return paper
}
