import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FREE_PATTERNS } from '../src/core/free-patterns.ts'
import { FREE_RECIPES, cookFree } from '../src/core/free-recipes.ts'
import { type Point, SIZE, UNIT, freeCut, freePaper, freeSilhouette, score } from '../src/core/freehand.ts'
import { area } from '../src/core/grid.ts'
import { type Paper, fold, unfoldOnce } from '../src/core/paper.ts'
import { type Loop, loopsToPath, traceMask } from '../src/core/trace.ts'

const V = { kind: 'v', c: 4 } as const
const ALL = SIZE * SIZE
const share = (mask: Uint8Array) => area(mask) / ALL
const near = (a: number, b: number, by = 0.003) => assert.ok(Math.abs(a - b) < by, `${a} is not near ${b}`)

const camomile = FREE_RECIPES.find((r) => r.id === 'camomile')!
const flower = cookFree(camomile)

const shake = (tremor: number) => ([x, y]: Point, i: number, count: number): Point =>
  i < 3 || i > count - 4 ? [x, y] : [x + tremor * Math.sin(i / 3), y + tremor * Math.cos(i / 2)]

test('folding halves the silhouette', () => {
  let paper = freePaper()
  for (const [i, axis] of camomile.folds.entries()) {
    paper = fold(paper, axis)
    near(share(freeSilhouette(paper)), 1 / 2 ** (i + 1))
  }
})

test('one cut at the fold opens into a symmetric hole', () => {
  const result = freeCut(fold(freePaper(), V), [[4.1, 3], [3, 3], [3, 5], [4.1, 5]])
  assert.ok(result.ok)
  const flat = unfoldOnce(result.paper)
  near(share(flat.mask!), 1 - 4 / 64)
  for (let y = 0; y < SIZE; y += 7)
    for (let x = 0; x < SIZE / 2; x += 7)
      assert.equal(flat.mask![y * SIZE + x], flat.mask![y * SIZE + SIZE - 1 - x])
  assert.equal(traceMask(flat.mask!, SIZE, SIZE / 8).length, 2)
})

test('unfinished and dividing cuts are refused', () => {
  const paper = fold(freePaper(), V)
  assert.deepEqual(freeCut(paper, [[-1, 4], [2, 4]]), { ok: false, error: 'open' })
  assert.deepEqual(freeCut(paper, [[2, 2], [2, 4]]), { ok: false, error: 'open' })
  assert.deepEqual(freeCut(paper, [[2.5, -1], [2.5, 9]]), { ok: false, error: 'apart' })
})

test('a loop with an entry slit leaves no scar', () => {
  const result = freeCut(freePaper(), [[-1, 4], [3, 4], [4, 3], [5, 4], [4, 5], [3, 4], [-1, 4.02]])
  assert.ok(result.ok)
  assert.equal(traceMask(result.paper.mask!, SIZE, SIZE / 8).length, 2)
})

test('traced outlines keep the area', () => {
  const mask = flower
  const total = traceMask(mask, SIZE, SIZE / 8).reduce((sum, l: Loop) => {
    return sum + l.reduce((s, [x, y], i) => {
      const [nx, ny] = l[(i + 1) % l.length]
      return s + (x * ny - nx * y) / 2
    }, 0)
  }, 0)
  near(total / 64, share(mask))
})

for (const recipe of FREE_RECIPES)
  test(`${recipe.id} can be cut, and the score reflects accuracy`, () => {
    const target = cookFree(recipe)
    assert.equal(score(freePaper().mask!, target).percent, 0)
    assert.equal(score(target, target).percent, 100)
    const left = share(target)
    assert.ok(left > 0.2 && left < 0.85, `${left}`)
    const steady = score(cookFree(recipe, shake(0.05)), target).percent
    const shaky = score(cookFree(recipe, shake(0.12)), target).percent
    console.log(`${recipe.id}: steady ${steady}%, shaky ${shaky}%`)
    assert.ok(shaky < steady && shaky > 65, `${steady}, ${shaky}`)
  })

test('the shipped patterns match their recipes', () => {
  const drawn = FREE_RECIPES.map((r) => {
    const loops = traceMask(cookFree(r), SIZE, UNIT).map((l) => l.map(([x, y]): Point => [+x.toFixed(2), +y.toFixed(2)]))
    return { id: r.id, pl: r.pl, en: r.en, path: loopsToPath(loops) }
  })
  assert.deepEqual(FREE_PATTERNS, drawn)
})

test('a cut is computed quickly', () => {
  const paper = camomile.folds.reduce<Paper>(fold, freePaper())
  const started = performance.now()
  for (let i = 0; i < 5; i++) freeCut(paper, camomile.cuts[0])
  console.log(`cut: ${Math.round((performance.now() - started) / 5)} ms`)
})
