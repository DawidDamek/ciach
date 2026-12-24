import assert from 'node:assert/strict'
import { LEVELS } from '../src/core/levels.ts'
import { type Page, drag, foldAll, openBrowser, press, screenPath, settled, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
const browser = await openBrowser()
const note = (p: Page) => p.run<string>(`document.querySelector('.note')?.textContent ?? ''`)
const heart = LEVELS.find((l) => l.id === 'half-2')!

const cases: Record<string, (p: Page) => Promise<void>> = {
  async 'refuses a cut that splits the sheet and one that stops midway'(p) {
    await p.go(`${url}?t#/half-2`)
    await foldAll(p, heart.recipe.folds)
    await drag(p, await screenPath(p, Array.from({ length: 9 }, (_, y) => [3, y])))
    assert.match(await note(p), /rozpadła/)
    await drag(p, await screenPath(p, [[0, 4], [1, 4], [2, 4]]))
    assert.match(await note(p), /od brzegu do brzegu/)
    assert.equal(await p.run('table.cuts'), 0)
  },
  async 'undo restores cuts and folds one by one'(p) {
    await p.go(`${url}?t#/half-2`)
    await foldAll(p, heart.recipe.folds)
    await drag(p, await screenPath(p, heart.recipe.cuts[0]))
    assert.equal(await p.run('table.cuts'), 1)
    await press(p, 'undo')
    await settled(p)
    assert.deepEqual(await p.run('[table.cuts, table.paper.folds.length]'), [0, 1])
    await press(p, 'undo')
    await settled(p)
    assert.deepEqual(await p.run('[table.canUndo, table.paper.folds.length]'), [false, 0])
  },
  async 'a wrong pattern is explained and can still be fixed'(p) {
    await p.go(`${url}?t#/half-2`)
    await foldAll(p, heart.recipe.folds)
    await drag(p, await screenPath(p, heart.recipe.cuts[0]))
    await press(p, 'unfold')
    await settled(p)
    assert.match(await note(p), /Jeszcze nie/)
    await foldAll(p, heart.recipe.folds)
    await drag(p, await screenPath(p, heart.recipe.cuts[1]))
    await press(p, 'unfold')
    await p.until(`!!document.querySelector('.won-title')`)
  },
  async 'two hints lead to the solution, then progress survives a reload'(p) {
    await p.go(`${url}?t#/star-5`)
    await press(p, 'hint')
    await press(p, 'hint')
    await p.until('table.paper.folds.length === 3')
    const { cuts } = LEVELS.find((l) => l.id === 'star-5')!.recipe
    for (const path of cuts) await drag(p, await screenPath(p, path))
    await press(p, 'unfold')
    await p.until(`!!document.querySelector('.won-title')`)
    await p.go(`${url}?again#/`)
    assert.equal(await p.run(`document.querySelectorAll('.tile.done[href="#/star-5"]').length`), 1)
  },
  async 'leaving during an animation does not break the next level'(p) {
    await p.go(`${url}?t#/half-2`)
    await settled(p)
    await p.run(`void table.fold({ kind: 'v', c: 4 }); location.hash = '#/half-3'`)
    await wait(700)
    assert.deepEqual(await p.run('[table.idle, table.paper.folds.length, table.canUndo]'), [true, 0, false])
  },
  async 'studio share link opens the same pattern'(p) {
    await p.go(`${url}?t#/studio`)
    await foldAll(p, heart.recipe.folds)
    await drag(p, await screenPath(p, heart.recipe.cuts[0]))
    await press(p, 'share')
    await wait(200)
    const [link, pattern] = await p.run<[string, number[]]>('[location.href, [...table.paper.present]]')
    await p.go(link.replace('/#', '/?copy#'))
    assert.deepEqual(await p.run('[...table.paper.present]'), pattern)
  },
  async 'broken links fall back safely and language switches in place'(p) {
    await p.go(`${url}?t#/studio/8.zzz`)
    assert.equal(await p.run('table.paper.present.length'), 256)
    await p.go(`${url}?x#/nope`)
    assert.equal(await p.run(`document.getElementById('home').hidden`), false)
    await press(p, 'lang')
    assert.equal(await p.run('document.documentElement.lang'), 'en')
  },
  async 'mouse players see the folding tip, not the keyboard cursor'(p) {
    await p.go(`${url}?t#/half-1`)
    await settled(p)
    assert.equal(await p.run('table.view.cursor'), null)
    assert.match(await note(p), /Kliknij znak/)
    const before = await p.run<number>('table.view.cellSize')
    await p.key('ArrowDown')
    await p.key('Enter')
    await settled(p)
    assert.match(await note(p), /prowadź nożyczki/)
    assert.equal(await p.run('table.view.cellSize'), before)
  },
  async 'daily pattern opens'(p) {
    await p.go(`${url}?t#/daily`)
    assert.equal(await p.run(`document.querySelector('.bar h1').textContent`), 'Wzór dnia')
  },
}

const touchCase = async () => {
  const p = await browser.page(390, 844, { touch: true })
  await p.go(`${url}?t#/half-1`)
  await p.run(`void table.fold({ kind: 'v', c: 4 })`)
  await wait(1200)
  const points = await screenPath(p, LEVELS[0].recipe.cuts[0])
  const at = ([x, y]: [number, number]) => [{ x, y }]
  await p.touch('touchStart', at(points[0]))
  for (const point of points.slice(1)) await p.touch('touchMove', at(point))
  await p.touch('touchEnd', [])
  assert.equal(await p.run('table.cuts'), 1)
  assert.equal(await p.run('document.documentElement.scrollWidth <= innerWidth'), true)
  p.close()
}

let failed = 0
await Promise.all(
  [...Object.entries(cases).map(([name, act]) => [name, async () => {
    const p = await browser.page(1280, 800, { calm: !name.includes('animation') })
    await p.go(url)
    await p.run(`localStorage.setItem('ciach', '{"lang":"pl","sound":false}')`)
    await act(p)
    assert.deepEqual(p.errors, [])
    p.close()
  }] as const), ['cutting works by touch', touchCase] as const].map(async ([name, act]) => {
    try {
      await act()
      console.log(`ok   ${name}`)
    } catch (e) {
      failed++
      console.log(`FAIL ${name}\n     ${(e as Error).message}`)
    }
  }),
)
await browser.close()
process.exit(failed ? 1 : 0)
