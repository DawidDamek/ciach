import assert from 'node:assert/strict'
import { FREE_RECIPES } from '../src/core/free-recipes.ts'
import { type Page, drag, foldAll, openBrowser, press, screenPath, settled, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
const out = process.argv[3]
const browser = await openBrowser()
const { folds, cuts } = FREE_RECIPES.find((r) => r.id === 'camomile')!
const shot = (p: Page, name: string) => (out ? p.shot(`${out}/${name}.png`) : Promise.resolve())
const text = (p: Page, selector: string) => p.run<string>(`document.querySelector('${selector}')?.textContent ?? ''`)

const hand = (path: [number, number][], tremor: number) =>
  path.map(([x, y], i): [number, number] =>
    i < 3 || i > path.length - 4 ? [x, y] : [x + tremor * Math.sin(i / 3), y + tremor * Math.cos(i / 2)],
  )

async function open(size: [number, number], touch = false) {
  const p = await browser.page(...size, { touch, scale: touch ? 2 : 1 })
  await p.go(url)
  await p.run(`localStorage.setItem('ciach', '{"lang":"pl","sound":false}')`)
  await p.go(`${url}?f#/free-camomile`)
  return p
}

async function desktop() {
  const p = await open([1280, 800])
  await settled(p)
  await shot(p, 'start')
  await foldAll(p, folds)
  await wait(500)
  await p.run(`(() => {
    window.gaps = []; let last = performance.now()
    const loop = (t) => { gaps.push(t - last); last = t; requestAnimationFrame(loop) }
    requestAnimationFrame(loop)
  })()`)
  for (const [i, cut] of cuts.entries()) {
    const path = await screenPath(p, hand(cut, 0.05))
    if (i === 1) {
      await drag(p, path, false)
      await wait(100)
      await shot(p, 'cutting')
      await p.mouse('mouseReleased', ...path[path.length - 1])
    } else await drag(p, path)
    await p.until(`table.cuts === ${i + 1}`, 1500)
  }
  await press(p, 'unfold')
  await p.until(`!document.querySelector('.score').hidden`, 4000)
  const gaps = await p.run<number[]>('gaps.sort((a, b) => a - b)')
  console.log(`frames: median ${gaps[gaps.length >> 1].toFixed(0)} ms, p95 ${gaps[Math.floor(gaps.length * 0.95)].toFixed(0)} ms, worst ${gaps.at(-1)!.toFixed(0)} ms`)
  await wait(1500)
  await shot(p, 'score')
  const percent = parseInt(await text(p, '.score'))
  console.log(`steady hand: ${percent}%`)
  assert.ok(percent > 85)
  assert.match(await text(p, '.counter'), new RegExp(`rekord: ${percent}%`))
  await press(p, 'undo')
  await settled(p)
  assert.equal(await p.run('table.paper.folds.length'), 3)
  await press(p, 'reset')
  await settled(p)
  assert.equal(await p.run('table.paper.mask.every((v) => v === 1)'), true)
  assert.deepEqual(p.errors, [])
}

async function mistakes() {
  const p = await open([1280, 800])
  await foldAll(p, folds.slice(0, 1))
  await drag(p, await screenPath(p, [[2, 2], [2, 3]]))
  assert.match(await text(p, '.note'), /poza kartką/)
  await drag(p, await screenPath(p, [[-0.5, 3], [1, 3], [2, 3]]))
  assert.match(await text(p, '.note'), /od brzegu do brzegu/)
  await drag(p, await screenPath(p, [[2.5, -0.3], [2.5, 4], [2.5, 8.3]]))
  assert.match(await text(p, '.note'), /rozpadła/)
  assert.equal(await p.run('table.cuts'), 0)
  assert.deepEqual(p.errors, [])
}

async function phone() {
  const p = await open([390, 844], true)
  for (const f of folds) {
    await p.run(`void table.fold(${JSON.stringify(f)})`)
    await p.until('table.idle')
  }
  await wait(900)
  for (const cut of cuts) {
    const path = (await screenPath(p, hand(cut, 0.08))).map(([x, y]) => [{ x, y }])
    await p.touch('touchStart', path[0])
    for (const at of path.slice(1)) await p.touch('touchMove', at)
    await p.touch('touchEnd', [])
  }
  await shot(p, 'phone-folded')
  assert.equal(await p.run('table.cuts'), 4)
  await p.run('void table.unfold()')
  await p.until(`!document.querySelector('.score').hidden`, 4000)
  await wait(1500)
  await shot(p, 'phone-score')
  console.log(`thumb: ${await text(p, '.score')}`)
  await p.go(`${url}?h#/`)
  await wait(1000)
  await shot(p, 'phone-home')
  assert.deepEqual(p.errors, [])
}

const results = await Promise.allSettled([desktop(), mistakes(), phone()])
await browser.close()
const failed = results.filter((r) => r.status === 'rejected')
for (const f of failed) console.error(f.reason)
console.log(`${results.length - failed.length}/${results.length} freehand scenarios passed`)
process.exit(failed.length ? 1 : 0)
