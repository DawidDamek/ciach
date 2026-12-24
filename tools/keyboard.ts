import assert from 'node:assert/strict'
import type { Vertex } from '../src/core/grid.ts'
import { LEVELS, type Level } from '../src/core/levels.ts'
import { type Paper, createPaper, cut, cutStarts, fold, foldAxes, silhouette } from '../src/core/paper.ts'
import { corners, nextStart, same } from '../src/core/route.ts'
import { type Page, openBrowser, settled } from './browser.ts'

const ARROWS: [string, Vertex][] = [
  ['ArrowRight', [1, 0]],
  ['ArrowLeft', [-1, 0]],
  ['ArrowDown', [0, 1]],
  ['ArrowUp', [0, -1]],
]
const url = process.argv[2] ?? 'http://localhost:4341/play/'

export function keysToStart(paper: Paper, from: Vertex, to: Vertex): string[] {
  const starts = cutStarts(paper.n, silhouette(paper))
  const seen = new Map<string, string[]>([[String(from), []]])
  const queue = [from]
  for (let at = queue.shift(); at; at = queue.shift()) {
    const keys = seen.get(String(at))!
    if (same(at, to)) return keys
    for (const [name, step] of ARROWS) {
      const next = nextStart(starts, at, step)
      if (seen.has(String(next))) continue
      seen.set(String(next), [...keys, name])
      queue.push(next)
    }
  }
  throw new Error('unreachable dot')
}

export async function keyFold(p: Page, paper: Paper, axis: { kind: string; c: number }) {
  await settled(p)
  const index = foldAxes(paper).findIndex((a) => a.kind === axis.kind && a.c === axis.c)
  assert.equal(await p.run('document.activeElement.id'), 'canvas')
  for (let i = 0; i <= index; i++) await p.key('Tab')
  await p.key('Enter')
  await p.until(`table.paper.folds.length === ${paper.folds.length + 1} && table.idle`)
}

export async function keyCut(p: Page, paper: Paper, path: Vertex[], finish = true) {
  await settled(p)
  const [start, ...rest] = corners(path)
  const from = await p.run<Vertex | null>('table.view.cursor')
  assert.ok(from, 'cursor is visible')
  for (const k of keysToStart(paper, from, start)) await p.key(k)
  await p.key('Enter')
  let at = start
  for (const [i, corner] of rest.entries()) {
    const dx = corner[0] - at[0]
    const dy = corner[1] - at[1]
    for (let n = 0; n < Math.abs(dx); n++) await p.key(dx > 0 ? 'ArrowRight' : 'ArrowLeft')
    for (let n = 0; n < Math.abs(dy); n++) await p.key(dy > 0 ? 'ArrowDown' : 'ArrowUp')
    if (finish || i < rest.length - 1) await p.key('Enter')
    at = corner
  }
}

async function solve(p: Page, { id, recipe }: Level) {
  await p.go(`${url}?k=${id}#/${id}`)
  await p.key('ArrowDown')
  let paper = createPaper(recipe.n)
  for (const axis of recipe.folds) {
    await keyFold(p, paper, axis)
    paper = fold(paper, axis)
  }
  for (const [i, path] of recipe.cuts.entries()) {
    await keyCut(p, paper, path)
    await p.until(`table.cuts === ${i + 1}`, 1500)
    const result = cut(paper, path)
    assert.ok(result.ok)
    paper = result.paper
  }
  await p.key('r')
  await p.until(`!!document.querySelector('.won-title')`, 3000)
}

async function escapeAndBackspace(p: Page) {
  await p.go(`${url}?k=esc#/half-2`)
  for (const k of ['ArrowDown', 'Enter', 'ArrowRight', 'ArrowDown', 'Enter', 'ArrowRight']) await p.key(k)
  const legs = await p.run<number>('table.legs.length')
  await p.key('Backspace')
  assert.equal(await p.run('table.legs.length'), legs - 1)
  await p.key('Escape')
  assert.deepEqual(await p.run('[table.keyMode, table.cuts, location.hash]'), ['choose', 0, '#/half-2'])
  await p.key('Escape')
  await p.until(`location.hash === '#/'`)
}

if (import.meta.main) {
  const browser = await openBrowser()
  const failures: string[] = []
  const queue = [...LEVELS]
  const page = async () => {
    const p = await browser.page(1280, 800, { calm: true })
    await p.go(url)
    await p.run(`localStorage.setItem('ciach', '{"lang":"pl","sound":false}')`)
    return p
  }
  await Promise.all([
    ...Array.from({ length: 5 }, async () => {
      const p = await page()
      for (let level = queue.shift(); level; level = queue.shift())
        await solve(p, level).catch((e) => failures.push(`${level!.id}: ${e.message}`))
      failures.push(...p.errors)
    }),
    page().then(escapeAndBackspace).catch((e) => failures.push(`escape: ${e.message}`)),
  ])
  await browser.close()
  console.log(`${LEVELS.length - failures.length}/${LEVELS.length} levels solved with the keyboard only`)
  if (failures.length) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
}
