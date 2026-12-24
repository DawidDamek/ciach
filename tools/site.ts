import assert from 'node:assert/strict'
import { PRESETS } from '../site/cuts.ts'
import { type Page, drag, openBrowser, screenPath, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/'
const out = process.argv[3]
const browser = await openBrowser()
const shot = (p: Page, name: string) => (out ? p.shot(`${out}/${name}.png`) : Promise.resolve())
const text = (p: Page, selector: string) => p.run<string>(`document.querySelector('${selector}').textContent`)
const ornament = (p: Page) => p.run<string>(`document.querySelector('#cutout-path').getAttribute('d')`)

async function open(path: string, size: [number, number], options = {}) {
  const p = await browser.page(...size, options)
  await p.go(url + path)
  await p.until(`!document.querySelector('#auto').disabled`)
  await p.until('table.view.frame === 0')
  return p
}

const click = (p: Page, id: string) => p.run(`document.querySelector('#${id}').click()`)

const scenarios: Record<string, () => Promise<Page>> = {
  async 'a cut made by hand decorates the page'() {
    const p = await open('pl/', [1440, 900])
    const before = await ornament(p)
    assert.equal(await p.run(`document.querySelector('#unfold').disabled`), true)
    for (const [i, path] of PRESETS[1].entries()) {
      await p.until('table.view.frame === 0')
      await drag(p, await screenPath(p, path))
      assert.equal(await p.run('table.cuts'), i + 1)
      if (i === 2) await shot(p, 'cutting')
    }
    assert.match(await text(p, '#note'), /Tnij dalej/)
    await click(p, 'unfold')
    await p.until(`document.querySelector('#unfold').textContent === 'Nowa kartka'`)
    await wait(1300)
    await shot(p, 'open')
    assert.notEqual(await ornament(p), before)
    assert.match(await text(p, '#credit'), /twoja robota/)
    assert.match(await p.run<string>(`document.querySelector('link[rel="icon"]').href`), /^data:image/)
    await p.run(`document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 860)`)
    await wait(400)
    await shot(p, 'lace')
    await p.run('scrollTo(0, 0)')
    await click(p, 'unfold')
    await p.until(`!document.querySelector('#auto').disabled`)
    assert.deepEqual(await p.run('[table.cuts, table.paper.folds.length]'), [0, 3])
    return p
  },
  async 'mistakes are explained'() {
    const p = await open('pl/', [1440, 900])
    await drag(p, await screenPath(p, [[3, 1], [3, 2]]))
    assert.match(await text(p, '#note'), /poza kartką/)
    await drag(p, await screenPath(p, [[3, -0.3], [3, 1], [3.2, 1.6]]))
    assert.match(await text(p, '#note'), /od brzegu do brzegu/)
    return p
  },
  async 'the page can cut for the visitor, with or without motion'() {
    const calm = await open('', [1280, 720], { calm: true })
    await click(calm, 'auto')
    await calm.until(`document.querySelector('#unfold').textContent === 'New sheet'`, 9000)
    assert.deepEqual(calm.errors, [])
    calm.close()
    const p = await open('', [1280, 720])
    for (let i = 0; i < 2; i++) {
      const before = await ornament(p)
      const started = Date.now()
      await click(p, 'auto')
      await wait(100)
      await p.until(`document.querySelector('#unfold').textContent === 'New sheet' && !document.querySelector('#auto').disabled`, 15000)
      console.log(`  cut for me: ${Date.now() - started} ms`)
      assert.notEqual(await ornament(p), before)
    }
    assert.match(await text(p, '#credit'), /will appear here/)
    return p
  },
  async 'a finger cuts on the paper and scrolls beside it'() {
    const p = await open('pl/', [390, 844], { touch: true, scale: 2 })
    assert.equal(await p.run('document.documentElement.scrollWidth'), 390)
    const touch = async (points: [number, number][]) => {
      await p.touch('touchStart', [{ x: points[0][0], y: points[0][1] }])
      for (const [x, y] of points.slice(1)) await p.touch('touchMove', [{ x, y }])
      await p.touch('touchEnd', [])
    }
    for (const [i, path] of PRESETS[2].entries()) {
      await p.until('table.view.frame === 0')
      await touch(await screenPath(p, path))
      assert.equal(await p.run('table.cuts'), i + 1)
      assert.equal(await p.run('scrollY'), 0)
    }
    await shot(p, 'phone-cut')
    await click(p, 'unfold')
    await p.until(`document.querySelector('#unfold').textContent === 'Nowa kartka'`)
    await wait(1200)
    await shot(p, 'phone-open')
    await touch(Array.from({ length: 12 }, (_, i): [number, number] => [200, 700 - i * 40]))
    await wait(500)
    assert.ok((await p.run<number>('scrollY')) > 100)
    return p
  },
  async 'every link leads somewhere and the game opens in the right language'() {
    const p = await open('pl/', [1440, 900])
    await p.run(`document.querySelector('#days').scrollIntoView()`)
    await p.until(`document.querySelectorAll('#days .pattern').length === 7`)
    const links = await p.run<string[]>(`[...document.querySelectorAll('a[href*="play/"]')].map((a) => a.href)`)
    assert.equal(new Set(links).size, 36 + 5)
    assert.equal(await p.run(`Promise.all([...document.images].map((i) => fetch(i.currentSrc || i.src).then((r) => r.ok))).then((all) => all.every(Boolean))`), true)
    const ids = await p.run<number>(`document.querySelectorAll('.wall li').length`)
    assert.equal(ids, 36)
    await p.go(links.find((l) => l.endsWith('star-5'))!)
    assert.deepEqual(await p.run(`[document.documentElement.lang, location.search, !!document.querySelector('.card')]`), ['pl', '', true])
    await p.run(`location.hash = '#/'`)
    await wait(200)
    assert.match(await p.run<string>(`document.querySelector('.hero-bar a').href`), /\/pl\/$/)
    return p
  },
}

let failed = 0
await Promise.all(
  Object.entries(scenarios).map(async ([name, act]) => {
    try {
      const p = await act()
      assert.deepEqual(p.errors, [])
      p.close()
      console.log(`ok   ${name}`)
    } catch (e) {
      failed++
      console.log(`FAIL ${name}\n     ${(e as Error).stack}`)
    }
  }),
)
await browser.close()
process.exit(failed ? 1 : 0)
