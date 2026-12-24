import { mkdirSync } from 'node:fs'
import { FREE_RECIPES } from '../src/core/free-recipes.ts'
import { drag, foldAll, openBrowser, screenPath, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
mkdirSync('public/site', { recursive: true })
const browser = await openBrowser()

const roosters = async (lang: string, name: string, size: [number, number], scale: number) => {
  const p = await browser.page(...size, { scale })
  await p.go(`${url}?lang=${lang}`)
  await p.run(`Math.random = () => 0.99; location.hash = '#/memory'`)
  await p.until('table.idle && !!table.paper.mask', 8000)
  await p.run(`(() => { let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 })()`)
  const { folds, cuts } = FREE_RECIPES.find((r) => r.id === 'roosters')!
  await foldAll(p, folds)
  for (const path of cuts) await drag(p, await screenPath(p, path))
  await wait(1800)
  await p.shot(`public/site/${name}.webp`)
  p.close()
}
await Promise.all(
  ['pl', 'en'].flatMap((lang) => [
    roosters(lang, `memory-${lang}`, [1200, 750], 1.5),
    roosters(lang, `memory-${lang}-phone`, [520, 667], 1.5),
  ]),
)

await Promise.all(
  ['pl', 'en'].map(async (lang) => {
    const p = await browser.page(1200, 630)
    await p.go(`${url}../${lang === 'pl' ? 'pl/' : ''}`)
    await p.until(`!document.querySelector('#auto').disabled`)
    await p.run(`document.querySelector('.dock').style.visibility = 'hidden'`)
    await p.run(`document.querySelector('#auto').click()`)
    await p.until(`document.querySelector('#unfold').textContent !== '${lang === 'pl' ? 'Rozłóż' : 'Unfold'}'`, 20000)
    await wait(1500)
    await p.shot(`public/site/og-${lang}.jpg`)
    p.close()
  }),
)
await browser.close()
