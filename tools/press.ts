import { mkdirSync, writeFileSync } from 'node:fs'
import { LEVELS } from '../src/core/levels.ts'
import { pathData } from '../src/core/outline.ts'
import { logoSvg } from '../src/ui/art.ts'

mkdirSync('press/patterns', { recursive: true })
writeFileSync('press/logo.svg', logoSvg(['#c8202e', '#1b4fa0', '#c8202e', '#1c614a', '#c8202e']))
for (const { id, recipe, target, chapter } of LEVELS)
  writeFileSync(
    `press/patterns/${id}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${recipe.n} ${recipe.n}"><path fill="${chapter.palette.paper}" d="${pathData(recipe.n, target)}"/></svg>`,
  )
