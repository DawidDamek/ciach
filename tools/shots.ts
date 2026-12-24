import { mkdirSync } from 'node:fs'
import { FREE_RECIPES } from '../src/core/free-recipes.ts'
import { LEVELS } from '../src/core/levels.ts'
import { drag, foldAll, openBrowser, press, screenPath, settled, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
const out = 'press/screens'
mkdirSync(out, { recursive: true })
const browser = await openBrowser()
const level = (id: string) => LEVELS.find((l) => l.id === id)!

const save = (lang: string, solved: string[] = []) =>
  `localStorage.setItem('ciach', ${JSON.stringify(JSON.stringify({ lang, sound: false, free: { heart: 91, leaf: 86, camomile: 78 }, records: { memory: 72, onecut: 9 }, solved: Object.fromEntries(solved.map((id) => [id, level(id).recipe.cuts.length])) }))})`

async function scene(name: string, lang: string, size: [number, number], hash: string, act: (p: Awaited<ReturnType<typeof browser.page>>) => Promise<unknown>, solved: string[] = [], touch = false) {
  const p = await browser.page(...size, { scale: touch ? 2 : 1.5, touch })
  await p.go(url)
  await p.run(save(lang, solved))
  await p.go(`${url}?s=${name}#/${hash}`)
  await act(p)
  await p.shot(`${out}/${name}-${lang}.png`)
  if (p.errors.length) console.error(name, p.errors)
  p.close()
}

const cutting = (id: string, share = 1) => async (p: Awaited<ReturnType<typeof browser.page>>) => {
  const { recipe } = level(id)
  await foldAll(p, recipe.folds)
  const last = recipe.cuts.length - 1
  for (const path of recipe.cuts.slice(0, last)) await drag(p, await screenPath(p, path))
  await wait(1700)
  const points = await screenPath(p, recipe.cuts[last])
  await drag(p, points.slice(0, Math.ceil(points.length * share)), false)
  await wait(120)
}

const won = (id: string) => async (p: Awaited<ReturnType<typeof browser.page>>) => {
  const { recipe } = level(id)
  await foldAll(p, recipe.folds)
  for (const path of recipe.cuts) await drag(p, await screenPath(p, path))
  await press(p, 'unfold')
  await p.until(`!!document.querySelector('.won-title')`)
  await wait(1600)
}

const recipeOf = (id: string) => FREE_RECIPES.find((r) => r.id === id)!

const freehand = (id: string, open: boolean, tremor = 0.05) => async (p: Awaited<ReturnType<typeof browser.page>>) => {
  const { folds, cuts } = recipeOf(id)
  await foldAll(p, folds)
  const shaky = (path: [number, number][]) =>
    path.map(([x, y], i): [number, number] => (i < 3 || i > path.length - 4 ? [x, y] : [x + tremor * Math.sin(i / 3), y + tremor * Math.cos(i / 2)]))
  for (const path of cuts.slice(0, open ? undefined : -2)) await drag(p, await screenPath(p, shaky(path)))
  if (open) await press(p, 'unfold')
  else {
    await wait(1700)
    const points = await screenPath(p, shaky(cuts[cuts.length - 2]))
    await drag(p, points.slice(0, Math.ceil(points.length * 0.7)), false)
  }
  await wait(1800)
}

const desk: [number, number] = [1440, 900]
const phone: [number, number] = [390, 844]
const all = LEVELS.map((l) => l.id)
const done = all.filter((_, i) => i % 7 !== 5)

for (const lang of ['pl', 'en'])
  await Promise.all([
    scene('home', lang, desk, '', () => wait(1200), done),
    scene('gallery', lang, [1440, 1900], '', (p) => p.run('scrollTo(0, 640)').then(() => wait(1200)), all),
    scene('cut', lang, desk, 'master-1', cutting('master-1'), all),
    scene('win', lang, desk, 'master-4', won('master-4'), all),
    scene('win-star', lang, desk, 'star-5', won('star-5'), all),
  ])

const { recipe } = level('quarter-5')
await Promise.all([
  scene('mistake', 'pl', desk, 'quarter-5', async (p) => {
    await foldAll(p, recipe.folds)
    await drag(p, await screenPath(p, recipe.cuts[0]))
    await drag(p, await screenPath(p, [[0, 4], [1, 3], [1, 4]]))
    await press(p, 'unfold')
    await settled(p)
  }, all),
  scene('hint', 'pl', desk, 'star-4', async (p) => {
    await press(p, 'hint')
    await press(p, 'hint')
    await wait(1800)
  }, all),
  scene('folding', 'pl', desk, 'strip-5', async (p) => {
    await settled(p)
    await p.run(`void table.fold({ kind: 'd', c: 0 })`)
    await wait(140)
  }, all),
  scene('phone-home', 'pl', phone, '', () => wait(1200), done, true),
  scene('phone-cut', 'pl', phone, 'star-2', cutting('star-2'), all, true),
  scene('phone-win', 'pl', phone, 'diagonal-6', won('diagonal-6'), all, true),
])
await Promise.all([
  scene('freehand', 'pl', desk, 'free-roosters', freehand('roosters', true)),
  scene('freehand-cut', 'pl', desk, 'free-butterfly', freehand('butterfly', false)),
  scene('challenges', 'pl', desk, '', (p) => p.run(`document.getElementById('challenges').scrollIntoView({ block: 'end' })`).then(() => wait(900)), all),
  scene('gauntlet', 'pl', desk, 'gauntlet', freehand('heart', false)),
  scene('phone-freehand', 'pl', phone, 'free-camomile', freehand('camomile', true), [], true),
])
await Promise.all([
  scene('studio', 'pl', desk, 'studio', async (p) => {
    const r = level('master-6').recipe
    await p.run(`document.querySelector('[data-act="grid"][data-value="1"]').click()`)
    await p.run(`document.querySelector('[data-act="colour"][data-value="2"]').click()`)
    await foldAll(p, r.folds)
    for (const path of r.cuts) await drag(p, await screenPath(p, path))
    await press(p, 'unfold')
    await settled(p)
  }),
  scene('phone-studio', 'pl', phone, 'studio', (p) => settled(p), [], true),
])
await browser.close()
