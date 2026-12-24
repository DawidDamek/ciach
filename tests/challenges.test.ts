import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generate, seeded } from '../src/core/generate.ts'
import { compare } from '../src/core/match.ts'
import { cook } from '../src/core/recipe.ts'
import { streak } from '../src/core/streak.ts'

const played = (...days: number[]) => (seed: number) => days.includes(seed)

test('the streak counts back from today, or from yesterday until today is solved', () => {
  const today = new Date(2027, 0, 2, 23, 59)
  assert.equal(streak(played(), today), 0)
  assert.equal(streak(played(20270102), today), 1)
  assert.equal(streak(played(20270101, 20261231), today), 2)
  assert.equal(streak(played(20270102, 20270101, 20261231, 20261229), today), 3)
  assert.equal(streak(played(20261231), today), 0)
})

test('the streak survives clock changes', () => {
  assert.equal(streak(played(20270327, 20270328, 20270329), new Date(2027, 2, 29, 0, 10)), 3)
  assert.equal(streak(played(20261024, 20261025, 20261026), new Date(2026, 9, 26, 0, 10)), 3)
})

test('one-cut puzzles are quick to make and solvable with one cut', () => {
  const rng = seeded(7)
  let slowest = 0
  for (let i = 0; i < 60; i++) {
    const started = performance.now()
    const { recipe, target } = generate({ n: 8, folds: 1 + (i % 3), cuts: 1 }, rng)
    slowest = Math.max(slowest, performance.now() - started)
    assert.equal(recipe.cuts.length, 1)
    assert.equal(recipe.folds.length, 1 + (i % 3))
    assert.ok(compare(8, cook(recipe).present, target).match)
  }
  console.log(`slowest puzzle: ${Math.round(slowest)} ms`)
  assert.ok(slowest < 400)
})
