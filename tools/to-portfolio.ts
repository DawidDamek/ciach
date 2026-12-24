import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { LEVELS } from '../src/core/levels.ts'
import { patternSvg } from '../src/ui/art.ts'

const TILES = ['half-4', 'quarter-4', 'diagonal-6', 'star-5', 'strip-2', 'master-3']

const portfolio = resolve(process.argv[2] ?? '../portfolio')
const target = join(portfolio, 'public/ciach')
if (!existsSync(join(portfolio, 'astro.config.mjs'))) throw new Error(`No portfolio in ${portfolio}`)
if (!existsSync('dist/play/index.html')) throw new Error('Run npm run build first')
if (existsSync(target) && !existsSync(join(target, 'play/index.html'))) throw new Error(`${target} is not a copy of the game`)

rmSync(target, { recursive: true, force: true })
cpSync('dist', target, { recursive: true })

const tiles = TILES.map((id) => {
  const level = LEVELS.find((l) => l.id === id)
  if (!level) throw new Error(`No level ${id}`)
  const [, path] = /<path d="([^"]+)"/.exec(patternSvg(level.recipe.n, level.target))!
  return { id, name: level.name, size: level.recipe.n, ...level.chapter.palette, path }
})
writeFileSync(join(portfolio, 'src/data/ciach.json'), JSON.stringify(tiles, null, 2) + '\n')
console.log(`Copied to ${target}`)
