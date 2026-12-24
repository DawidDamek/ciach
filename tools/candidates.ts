import { mkdirSync, writeFileSync } from 'node:fs'
import { type Shape, generate, seeded } from '../src/core/generate.ts'
import type { Axis } from '../src/core/grid.ts'
import { pathData } from '../src/core/outline.ts'
import { formatRecipe } from '../src/core/recipe.ts'

const ax = (s: string): Axis[] =>
  s.split(' ').map((f) => ({ kind: f[0] as Axis['kind'], c: Number(f.slice(1)) }))

const sets: Record<string, { shape: Shape; count: number }> = {
  half: { shape: { n: 8, folds: ax('v4'), cuts: 2 }, count: 60 },
  quarter: { shape: { n: 8, folds: ax('v4 h4'), cuts: 2 }, count: 60 },
  diagonal: { shape: { n: 8, folds: ax('d0 a8'), cuts: 2 }, count: 60 },
  star: { shape: { n: 8, folds: ax('v4 h4 d0'), cuts: 2 }, count: 60 },
  star3: { shape: { n: 8, folds: ax('v4 h4 d0'), cuts: 3 }, count: 60 },
  strip: { shape: { n: 8, folds: ax('v4 v2'), cuts: 2 }, count: 40 },
  strip3: { shape: { n: 8, folds: ax('v4 v2 h4'), cuts: 2 }, count: 40 },
  big: { shape: { n: 16, folds: ax('v8 h8 d0'), cuts: 4 }, count: 80 },
}

mkdirSync('tools/out', { recursive: true })
const recipes: Record<string, string[]> = {}
for (const [name, { shape, count }] of Object.entries(sets)) {
  const items = Array.from({ length: count }, (_, i) => generate(shape, seeded(i * 7919 + 13)))
  recipes[name] = items.map((i) => formatRecipe(i.recipe))
  const cells = items
    .map(
      ({ target }, i) =>
        `<div><svg viewBox="-.2 -.2 ${shape.n + 0.4} ${shape.n + 0.4}"><path d="${pathData(shape.n, target)}" fill="#c8202e" fill-rule="evenodd"/></svg>${i}</div>`,
    )
    .join('')
  writeFileSync(
    `tools/out/${name}.html`,
    `<style>body{margin:12px;background:#f7c4d6;font:13px sans-serif;display:grid;grid-template-columns:repeat(10,1fr);gap:10px}svg{display:block;width:100%}div{text-align:center}</style>${cells}`,
  )
}
writeFileSync('tools/out/recipes.json', JSON.stringify(recipes, null, 1))
