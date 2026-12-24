import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEVELS } from '../src/core/levels.ts'
import { compare } from '../src/core/match.ts'
import { components } from '../src/core/grid.ts'
import { bestPlan } from '../src/core/solve.ts'

test('there are 36 levels with unique ids and names', () => {
  assert.equal(LEVELS.length, 36)
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, 36)
  assert.equal(new Set(LEVELS.map((l) => l.name.pl)).size, 36)
  assert.equal(new Set(LEVELS.map((l) => l.name.en)).size, 36)
})

test('no two levels ask for the same pattern', () => {
  for (const a of LEVELS)
    for (const b of LEVELS)
      if (a.index < b.index && a.recipe.n === b.recipe.n)
        assert.equal(compare(a.recipe.n, a.target, b.target).match, false, `${a.id} = ${b.id}`)
})

for (const level of LEVELS) {
  test(`${level.id}: par of ${level.recipe.cuts.length} is the real minimum for a single folding`, () => {
    assert.equal(components(level.recipe.n, level.target).length, 1)
    assert.equal(bestPlan(level.recipe.n, level.target).cuts, level.recipe.cuts.length)
  })
}
