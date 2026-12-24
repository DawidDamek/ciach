import { mkdirSync, writeFileSync } from 'node:fs'
import { FREE_RECIPES, cookFree } from '../src/core/free-recipes.ts'
import { SIZE, UNIT } from '../src/core/freehand.ts'
import { loopsToPath, traceMask } from '../src/core/trace.ts'

const patterns = FREE_RECIPES.map((r) => {
  const path = loopsToPath(traceMask(cookFree(r), SIZE, UNIT).map((l) => l.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])))
  return { id: r.id, pl: r.pl, en: r.en, path }
})
writeFileSync(
  'src/core/free-patterns.ts',
  `export interface FreePattern {\n  id: string\n  pl: string\n  en: string\n  path: string\n}\n\nexport const FREE_PATTERNS: FreePattern[] = [\n${patterns.map((p) => `  { id: '${p.id}', pl: '${p.pl}', en: '${p.en}', path: '${p.path}' },`).join('\n')}\n]\n`,
)
mkdirSync('press/patterns', { recursive: true })
for (const p of patterns)
  writeFileSync(`press/patterns/free-${p.id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#c2186b" d="${p.path}"/></svg>`)
mkdirSync('tools/out', { recursive: true })
writeFileSync(
  'tools/out/free.html',
  `<body style="margin:20px;background:#9fd3b4;display:grid;grid-template-columns:repeat(3,1fr);gap:24px;font:16px sans-serif">${patterns.map((p) => `<div><svg viewBox="0 0 8 8" style="width:100%"><path fill="#c2186b" d="${p.path}"/></svg>${p.pl} ${p.path.length}</div>`).join('')}`,
)
