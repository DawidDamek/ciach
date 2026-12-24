import assert from 'node:assert/strict'
import { FREE_RECIPES, type FreeRecipe, cookFree } from '../src/core/free-recipes.ts'
import { area } from '../src/core/grid.ts'
import { dailySeed } from '../src/core/generate.ts'
import { LEVELS } from '../src/core/levels.ts'
import { type Page, drag, foldAll, openBrowser, press, screenPath, settled, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
const out = process.argv[3]
const browser = await openBrowser()
const areas = FREE_RECIPES.map((r) => area(cookFree(r)))
const shot = (p: Page, name: string) => (out ? p.shot(`${out}/${name}.png`) : Promise.resolve())
const text = (p: Page, selector: string) => p.run<string>(`document.querySelector('${selector}')?.textContent ?? ''`)
const saved = (p: Page) => p.run<any>(`JSON.parse(localStorage.getItem('ciach'))`)
const over = (p: Page) => p.until(`!!document.querySelector('.won-title')`, 5000)

async function open(hash: string, save = {}, size: [number, number] = [1280, 800], touch = false) {
  const p = await browser.page(...size, { touch, scale: touch ? 2 : 1 })
  await p.go(url)
  await p.run(`localStorage.setItem('ciach', ${JSON.stringify(JSON.stringify({ lang: 'pl', sound: false, ...save }))})`)
  await p.go(`${url}?c#/${hash}`)
  return p
}

async function cutAll(p: Page, recipe: FreeRecipe, count = recipe.cuts.length) {
  await foldAll(p, recipe.folds)
  for (const [i, path] of recipe.cuts.slice(0, count).entries()) {
    await drag(p, await screenPath(p, path))
    await p.until(`table.cuts === ${i + 1}`, 1500)
  }
}

const scenarios: Record<string, () => Promise<Page>> = {
  async 'every freehand pattern can be cut and leads to the next one'() {
    const p = await open('freehand', { freeBest: 41 })
    for (const [i, recipe] of FREE_RECIPES.entries()) {
      assert.equal(await text(p, '.bar h1'), recipe.pl)
      await settled(p)
      await cutAll(p, recipe)
      await press(p, 'unfold')
      await p.until(`!document.querySelector('.score').hidden`, 4000)
      const percent = parseInt(await text(p, '.score'))
      console.log(`  ${recipe.id}: ${percent}%`)
      assert.ok(percent >= 90)
      assert.equal((await saved(p)).free[recipe.id], percent)
      if (recipe.id === 'leaf') await wait(1200).then(() => shot(p, 'practice-score'))
      const next = FREE_RECIPES[i + 1]
      assert.equal(await p.run(`document.querySelector('.offer').getAttribute('href')`), next ? `#/free-${next.id}` : '#/')
      if (recipe.id === 'camomile') assert.match(await text(p, '.note'), /Nowy rekord/)
      await p.run(`document.querySelector('.offer').click()`)
      await wait(150)
    }
    assert.equal(await p.run(`document.querySelectorAll('#freehand .tile.done').length`), 6)
    assert.ok(await p.run<number>('scrollY') > 1000)
    return p
  },
  async 'an old freehand record moves to the camomile'() {
    const p = await open('', { freeBest: 63 })
    assert.match(await text(p, 'a[href="#/free-camomile"]'), /63%/)
    return p
  },
  async 'from memory: the pattern disappears and one attempt is scored'() {
    const p = await open('memory')
    assert.match(await text(p, '.note'), /Zapamiętaj wzór: 5/)
    const shown = await p.run<number>('table.paper.mask.reduce((a, b) => a + b)')
    const recipe = FREE_RECIPES[areas.reduce((best, a, i) => (Math.abs(a - shown) < Math.abs(areas[best] - shown) ? i : best), 0)]
    await wait(600)
    await shot(p, 'memory-look')
    assert.equal(await p.run('table.idle'), false)
    await p.until('table.idle', 7000)
    assert.equal(await p.run('table.paper.mask.every((v) => v === 1)'), true)
    assert.equal(await p.run(`document.querySelector('[data-act="unfold"]').disabled`), true)
    await cutAll(p, recipe)
    await wait(1500)
    await shot(p, 'memory-cut')
    await press(p, 'unfold')
    await over(p)
    await wait(600)
    await shot(p, 'memory-end')
    const title = await text(p, '.won-title')
    console.log(`  ${title}`)
    assert.ok(title.startsWith(recipe.pl))
    const { records } = await saved(p)
    assert.ok(records.memory >= 90)
    await p.key('r')
    await p.key('z')
    await wait(200)
    assert.deepEqual(await p.run('[table.idle, table.paper.folds.length]'), [false, 0])
    await press(p, 'again')
    assert.match(await text(p, '.note'), /Zapamiętaj/)
    await p.run(`location.hash = '#/half-1'`)
    await wait(5600)
    assert.deepEqual(await p.run('[table.idle, !!table.paper.mask]'), [true, false])
    return p
  },
  async 'one cut: the series grows until the first miss'() {
    const p = await open('onecut')
    for (let round = 0; round < 7; round++) {
      await settled(p)
      const recipe = await p.run<{ folds: { kind: string; c: number }[]; cuts: [number, number][][] }>('mode().answer')
      assert.equal(recipe.folds.length, Math.min(3, 1 + Math.floor(round / 3)))
      if (round === 6) await shot(p, 'onecut')
      await foldAll(p, recipe.folds)
      await drag(p, await screenPath(p, recipe.cuts[0]))
      await over(p)
      assert.equal(await text(p, '.won-title'), 'Pasuje!')
      if (round === 6) await wait(1500).then(() => shot(p, 'onecut-win'))
      await press(p, 'next')
      await wait(50)
    }
    assert.equal((await saved(p)).records.onecut, 7)
    await settled(p)
    await drag(p, await screenPath(p, [[0, 1], [1, 0]]))
    await over(p)
    assert.equal(await text(p, '.won-title'), 'Koniec serii')
    assert.match(await text(p, '.dock'), /Seria: 7\. Nowy rekord!/)
    await wait(1200)
    await shot(p, 'onecut-end')
    await press(p, 'again')
    await settled(p)
    assert.match(await text(p, '.counter'), /1 złożenie\. Seria: 0/)
    return p
  },
  async 'one cut can be played with the keyboard'() {
    const p = await open('onecut')
    await settled(p)
    const { folds, cuts } = await p.run<{ folds: { kind: string; c: number }[]; cuts: [number, number][][] }>('mode().answer')
    await p.run(`table.fold(${JSON.stringify(folds[0])})`)
    await settled(p)
    await p.key('ArrowDown')
    assert.match(await text(p, '.note'), /Strzałki: wybierz kropkę/)
    const [path] = cuts
    await p.run(`table.setCursor(${JSON.stringify(path[0])})`)
    await p.key('Enter')
    assert.match(await text(p, '.note'), /prowadź nożyczki/)
    for (const [i, [x, y]] of path.entries()) {
      if (!i) continue
      const [dx, dy] = [x - path[i - 1][0], y - path[i - 1][1]]
      if (dx) await p.key(dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      if (dy) await p.key(dy > 0 ? 'ArrowDown' : 'ArrowUp')
      await p.key('Enter')
    }
    await over(p)
    assert.equal(await text(p, '.won-title'), 'Pasuje!')
    await p.key('Enter')
    await settled(p)
    assert.match(await text(p, '.counter'), /Seria: 1/)
    return p
  },
  async 'no undo: folds can be taken back, cuts cannot, the average is kept'() {
    const p = await open('gauntlet')
    for (const [i, recipe] of FREE_RECIPES.entries()) {
      await settled(p)
      if (!i) {
        await foldAll(p, recipe.folds)
        await press(p, 'undo')
        await settled(p)
        assert.equal(await p.run('table.paper.folds.length'), 0)
      }
      await cutAll(p, recipe, i === 5 ? 1 : undefined)
      await p.key('z')
      await wait(50)
      assert.ok((await p.run<number>('table.cuts')) > 0)
      assert.equal(await p.run('table.canUndo'), false)
      if (i === 5) await wait(1300).then(() => shot(p, 'gauntlet'))
      await p.key('r')
      await over(p)
      if (i < 5) await press(p, 'next')
    }
    const { records } = await saved(p)
    console.log(`  ${await text(p, '.dock [role="status"]')}`)
    assert.match(await text(p, '.won-title'), new RegExp(`Średnia: ${records.gauntlet}%`))
    assert.ok(records.gauntlet > 70 && records.gauntlet < 95)
    await wait(600)
    await shot(p, 'gauntlet-end')
    return p
  },
  async 'the day streak shows on the home page and after the daily pattern'() {
    const days = [1, 2, 3].map((back) => dailySeed(new Date(Date.now() - back * 864e5)))
    const p = await open('', { solved: Object.fromEntries(days.map((d) => [`daily-${d}`, 2])) })
    assert.match(await text(p, '.extra-name small'), /Seria: 3\u00a0dni/)
    await p.run(`document.querySelector('.extras').scrollIntoView({ block: 'end' })`)
    await wait(300)
    await shot(p, 'streak')
    return p
  },
  async 'home on a computer'() {
    const p = await open('', {
      solved: Object.fromEntries(LEVELS.slice(0, 20).map((l) => [l.id, 1])),
      free: { heart: 91, leaf: 78, camomile: 64 },
      records: { onecut: 9, memory: 72 },
    })
    await wait(900)
    await shot(p, 'home-top')
    await press(p, 'jump')
    await wait(900)
    await p.run(`document.getElementById('challenges').scrollIntoView({ block: 'end' })`)
    await wait(500)
    await shot(p, 'home-bands')
    return p
  },
  async 'phone layout'() {
    const p = await open('', { records: { onecut: 9 } }, [390, 844], true)
    await wait(900)
    await p.run(`document.querySelector('.extras').scrollIntoView()`)
    await wait(300)
    await shot(p, 'phone-extras')
    await p.run(`document.getElementById('challenges').scrollIntoView()`)
    await wait(300)
    await shot(p, 'phone-challenges')
    assert.equal(await p.run('document.documentElement.scrollWidth <= 390'), true)
    await p.go(`${url}?m#/memory`)
    await wait(700)
    await shot(p, 'phone-memory')
    await p.go(`${url}?m#/gauntlet`)
    await settled(p)
    await wait(500)
    await shot(p, 'phone-gauntlet')
    return p
  },
}

for (const [name, size] of [['upright', [360, 740]], ['sideways', [844, 390]]] as [string, [number, number]][])
  scenarios[`the leaf cut with a finger, phone ${name}`] = async () => {
    const p = await open('', { solved: { [`daily-${dailySeed(new Date())}`]: 2 } }, size, true)
    assert.equal(await p.run('document.documentElement.scrollWidth'), size[0])
    await p.run(`document.querySelector('.extras').scrollIntoView()`)
    await wait(300)
    await shot(p, `${name}-extras`)
    await p.go(`${url}?m#/free-leaf`)
    const leaf = FREE_RECIPES[1]
    await p.run(`table.fold(${JSON.stringify(leaf.folds[0])})`)
    await wait(900)
    for (const [i, cut] of leaf.cuts.entries()) {
      const path = (await screenPath(p, cut)).map(([x, y]) => [{ x, y }])
      await p.touch('touchStart', path[0])
      for (const at of path.slice(1)) await p.touch('touchMove', at)
      await p.touch('touchEnd', [])
      assert.equal(await p.run('table.cuts'), i + 1)
    }
    await p.run('table.unfold()')
    await p.until(`!document.querySelector('.score').hidden`, 4000)
    await wait(1300)
    await shot(p, `${name}-score`)
    return p
  }

let failed = 0
const queue = Object.entries(scenarios)
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, act] = next
      try {
        const p = await act()
        assert.deepEqual(p.errors, [])
        p.close()
        console.log(`ok   ${name}`)
      } catch (e) {
        failed++
        console.log(`FAIL ${name}\n     ${(e as Error).stack}`)
      }
    }
  }),
)
await browser.close()
process.exit(failed ? 1 : 0)
