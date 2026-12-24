import { LEVELS } from '../src/core/levels.ts'
import { type Page, drag, foldAll, openBrowser, press, screenPath, wait } from './browser.ts'

const url = process.argv[2] ?? 'http://localhost:4341/play/'
const browser = await openBrowser()
const failures: string[] = []

async function play(p: Page, level: (typeof LEVELS)[number]) {
  await p.go(`${url}?t=${level.id}#/${level.id}`)
  await foldAll(p, level.recipe.folds)
  for (const [i, path] of level.recipe.cuts.entries()) {
    await drag(p, await screenPath(p, path))
    await p.until(`table.cuts === ${i + 1}`, 1500)
  }
  await press(p, 'unfold')
  await p.until(`!!document.querySelector('.won-title')`, 3000)
}

const queue = [...LEVELS]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    const p = await browser.page(1280, 800, { calm: true })
    for (let level = queue.shift(); level; level = queue.shift()) {
      try {
        await play(p, level)
      } catch (e) {
        failures.push(`${level.id}: ${(e as Error).message}`)
      }
    }
    failures.push(...p.errors)
    p.close()
  }),
)
console.log(`${LEVELS.length - failures.length}/${LEVELS.length} levels solved with the mouse`)

const p = await browser.page(1280, 800)
await p.go(`${url}#/master-1`)
await wait(300)
const fps = await p.run<{ frames: number; worst: number }>(`(async () => {
  const gaps = []
  let last = performance.now()
  let on = true
  const loop = (t) => { gaps.push(t - last); last = t; if (on) requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  for (const f of levels.find((l) => l.id === 'master-1').recipe.folds) await table.fold(f)
  await table.unfold()
  on = false
  gaps.sort((a, b) => a - b)
  return { frames: gaps.length, worst: Math.round(gaps[Math.floor(gaps.length * 0.95)]) }
})()`)
console.log(`fold and unfold: ${fps.frames} frames, 95th percentile gap ${fps.worst} ms`)
failures.push(...p.errors)

await browser.close()
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
