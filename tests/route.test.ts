import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Vertex } from '../src/core/grid.ts'
import { LEVELS } from '../src/core/levels.ts'
import { type Paper, createPaper, cut, cutStarts, fold, silhouette } from '../src/core/paper.ts'
import { corners, drag, follow, isComplete, nextStart } from '../src/core/route.ts'

const ARROWS: Vertex[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

function states() {
  return LEVELS.flatMap(({ id, recipe }) => {
    const out: { id: string; paper: Paper; path?: Vertex[] }[] = []
    let paper = createPaper(recipe.n)
    out.push({ id, paper })
    for (const axis of recipe.folds) out.push({ id, paper: (paper = fold(paper, axis)) })
    for (const path of recipe.cuts) {
      out.push({ id, paper, path })
      const result = cut(paper, path)
      assert.ok(result.ok)
      paper = result.paper
    }
    out.push({ id, paper })
    return out
  })
}

test('arrow keys reach every starting dot', () => {
  for (const { id, paper } of states()) {
    const starts = cutStarts(paper.n, silhouette(paper))
    const seen = new Set([String(starts[0])])
    const queue = [starts[0]]
    for (let at = queue.pop(); at; at = queue.pop()) {
      for (const arrow of ARROWS) {
        const next = nextStart(starts, at, arrow)
        if (!seen.has(String(next))) {
          seen.add(String(next))
          queue.push(next)
        }
      }
    }
    assert.equal(seen.size, starts.length, id)
  }
})

test('marking the corners is enough to draw every solution', () => {
  for (const { id, paper, path } of states()) {
    if (!path) continue
    const region = silhouette(paper)
    const [start, ...rest] = corners(path)
    let drawn: Vertex[] = [start]
    for (const corner of rest) drawn = follow(paper.n, region, drawn, corner)
    assert.deepEqual(drawn, path, id)
    assert.ok(isComplete(paper.n, region, drawn))
  }
})

test('dragging along every solution follows it, and dragging back erases it', () => {
  for (const { id, paper, path } of states()) {
    if (!path) continue
    const region = silhouette(paper)
    let drawn: Vertex[] = [path[0]]
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]]
      drawn = drag(paper.n, region, drawn, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
      drawn = drag(paper.n, region, drawn, b)
      assert.deepEqual(drawn, path.slice(0, i + 1), id)
    }
    for (let i = path.length - 2; i >= 0; i--) drawn = drag(paper.n, region, drawn, path[i])
    assert.ok(drawn.length < path.length, id)
  }
})
