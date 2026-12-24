import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daily, generate, seeded } from '../src/core/generate.ts'
import { type Axis, area, centroid, reflectTri, triAt, triCount } from '../src/core/grid.ts'
import { compare } from '../src/core/match.ts'
import { outline } from '../src/core/outline.ts'
import { createPaper, cut, fold, foldAxes, foldedEdges, footprint, silhouette, unfoldOnce } from '../src/core/paper.ts'
import { cook, formatRecipe, parseRecipe } from '../src/core/recipe.ts'
import { decodePattern, encodePattern } from '../src/core/share.ts'
import { bestPlan } from '../src/core/solve.ts'

const V: Axis = { kind: 'v', c: 4 }
const H: Axis = { kind: 'h', c: 4 }

const polygonArea = (loop: [number, number][]) =>
  loop.reduce((s, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length]
    return s + (x * ny - nx * y) / 2
  }, 0)

test('centroid and triAt are inverse', () => {
  for (let t = 0; t < triCount(8); t++) assert.equal(triAt(8, ...centroid(8, t)), t)
})

test('reflection twice is identity', () => {
  for (const axis of foldAxes(createPaper(8)))
    for (let t = 0; t < triCount(8); t++) assert.equal(reflectTri(8, axis, reflectTri(8, axis, t)), t)
})

test('a square offers four folds, a rectangle two, a triangle one', () => {
  const square = createPaper(8)
  assert.equal(foldAxes(square).length, 4)
  assert.equal(foldAxes(fold(square, V)).length, 2)
  assert.equal(foldAxes(fold(square, { kind: 'd', c: 0 })).length, 1)
})

test('each fold halves the footprint and stacks distinct layers', () => {
  let paper = createPaper(8)
  for (let i = 1; i <= 4; i++) {
    paper = fold(paper, foldAxes(paper)[0])
    assert.equal(area(footprint(paper)), triCount(8) / 2 ** i)
    const seen = new Set(Array.from(paper.pos, (p, t) => `${p}:${paper.z[t]}`))
    assert.equal(seen.size, triCount(8))
  }
  assert.equal(foldAxes(paper).length, 0)
})

test('unfolding returns to the previous fold', () => {
  const once = fold(createPaper(8), V)
  assert.deepEqual(unfoldOnce(fold(once, H)).pos, once.pos)
})

test('cutting a folded edge makes a mirrored hole', () => {
  const result = cut(fold(createPaper(8), V), [[4, 3], [3, 4], [4, 5]])
  assert.ok(result.ok)
  assert.equal(triCount(8) - area(result.paper.present), 8)
  assert.equal(outline(8, result.paper.present).length, 2)
})

test('a cut that would split the sheet is refused', () => {
  const result = cut(fold(createPaper(8), V), [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [3, 8]])
  assert.deepEqual(result, { ok: false, error: 'apart' })
})

test('a cut through empty space is refused', () => {
  const result = cut(fold(createPaper(8), V), [[4, 3], [5, 3]])
  assert.deepEqual(result, { ok: false, error: 'open' })
})

test('outline area equals the region area', () => {
  for (let s = 1; s < 30; s++) {
    const { target } = generate({ n: 8, folds: 2, cuts: 2 }, seeded(s))
    const total = outline(8, target).reduce((sum, l) => sum + polygonArea(l), 0)
    assert.equal(total, area(target) / 4)
  }
})

test('silhouette ignores positions where every layer is gone', () => {
  const result = cut(fold(createPaper(8), V), [[0, 2], [1, 1], [2, 0]])
  assert.ok(result.ok)
  assert.equal(area(silhouette(result.paper)), triCount(8) / 2 - 8)
})

test('rotated patterns match, different ones report the difference', () => {
  const corner = cut(createPaper(8), [[0, 2], [1, 1], [2, 0]])
  const other = cut(createPaper(8), [[8, 6], [7, 7], [6, 8]])
  assert.ok(corner.ok && other.ok)
  assert.equal(compare(8, corner.paper.present, other.paper.present).match, true)
  const plain = compare(8, createPaper(8).present, corner.paper.present)
  assert.equal(plain.match, false)
  assert.equal(area(plain.extra), 8)
  assert.equal(area(plain.missing), 0)
})

test('recipes survive a round trip', () => {
  const { recipe, target } = generate({ n: 8, folds: 3, cuts: 2 }, seeded(7))
  const again = parseRecipe(formatRecipe(recipe))
  assert.deepEqual(again, recipe)
  assert.deepEqual(cook(again).present, target)
})

test('solver finds the obvious one-cut diamond', () => {
  const result = cut(fold(createPaper(8), V), [[4, 3], [3, 4], [4, 5]])
  assert.ok(result.ok)
  const plan = bestPlan(8, result.paper.present)
  assert.equal(plan.cuts, 1)
  assert.equal(plan.folds.length, 1)
})

test('daily pattern is stable for a date and changes the next day', () => {
  const a = daily(new Date(2026, 11, 24))
  assert.deepEqual(a, daily(new Date(2026, 11, 24)))
  assert.notDeepEqual(a.target, daily(new Date(2026, 11, 25)).target)
})

test('every day of a year generates in reasonable time', () => {
  for (let i = 0; i < 365; i++) {
    const started = performance.now()
    daily(new Date(2027, 0, 1 + i))
    assert.ok(performance.now() - started < 1500)
  }
})

test('shared links decode to the same pattern and reject junk', () => {
  for (const n of [8, 16]) {
    const { target } = generate({ n, folds: 3, cuts: 2 }, seeded(n))
    assert.deepEqual(decodePattern(encodePattern(n, target)), { n, pattern: target })
  }
  for (const junk of ['', '8', '8.', '8.abc', '9.AAAA', '8.%%%', `8.${'A'.repeat(43)}`])
    assert.equal(decodePattern(junk), null)
})

test('folded edges are found where layers are joined, loose edges are not', () => {
  const half = foldedEdges(fold(createPaper(8), V))
  assert.equal(half.length, 8)
  assert.ok(half.every(([a, b]) => a[0] === 4 && b[0] === 4))
  const quarter = foldedEdges(fold(fold(createPaper(8), V), H))
  assert.equal(quarter.length, 8)
  assert.ok(quarter.every(([a, b]) => (a[0] === 4 && b[0] === 4) || (a[1] === 4 && b[1] === 4)))
  assert.equal(foldedEdges(createPaper(8)).length, 0)
})
