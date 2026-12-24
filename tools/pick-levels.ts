import { readFileSync, writeFileSync } from 'node:fs'

const recipes: Record<string, string[]> = JSON.parse(readFileSync('tools/out/recipes.json', 'utf8'))
const DIAMOND = '8|v4|4,2 3,3 2,4 3,5 4,6'

const picks: [string, [string, string, string][]][] = [
  ['half', [[DIAMOND, 'Romb', 'Diamond'], ['half:17', 'Serce', 'Heart'], ['half:10', 'Domek', 'Cottage'], ['half:1', 'Kot', 'Cat'], ['half:33', 'Tulipan', 'Tulip'], ['half:36', 'Sowa', 'Owl']]],
  ['quarter', [['quarter:12', 'Okno', 'Window'], ['quarter:24', 'Guzik', 'Button'], ['quarter:21', 'Kokarda', 'Bow'], ['quarter:36', 'Oko', 'Eye'], ['quarter:34', 'Motyl', 'Butterfly'], ['quarter:56', 'Skrzynia', 'Chest']]],
  ['diagonal', [['diagonal:7', 'Domino', 'Domino'], ['diagonal:28', 'Latawiec', 'Kite'], ['diagonal:17', 'Cukierek', 'Sweet'], ['diagonal:57', 'Ramka', 'Frame'], ['diagonal:40', 'Strzały', 'Arrows'], ['diagonal:55', 'Iskra', 'Spark']]],
  ['star', [['star:16', 'Gwiazda', 'Star'], ['star:18', 'Młyn', 'Mill'], ['star:38', 'Kwiat', 'Flower'], ['star:27', 'Śnieżynka', 'Snowflake'], ['star3:12', 'Gwiazdka', 'Little star'], ['star3:28', 'Rozeta', 'Rosette']]],
  ['strip', [['strip:37', 'Płot', 'Fence'], ['strip:18', 'Kamienice', 'Townhouses'], ['strip3:6', 'Maska', 'Mask'], ['strip3:31', 'Kości', 'Dice'], ['strip3:8', 'Latarnie', 'Lanterns'], ['strip3:22', 'Tancerze', 'Dancers']]],
  ['master', [['big:19', 'Kompas', 'Compass'], ['big:49', 'Koniczyna', 'Clover'], ['big:13', 'Dywan', 'Carpet'], ['big:35', 'Witraż', 'Stained glass'], ['big:34', 'Kryształ', 'Crystal'], ['big:42', 'Arcydzieło', 'Masterpiece']]],
]

const body = picks
  .map(([id, levels]) => {
    const rows = levels.map(([ref, pl, en]) => {
      const [set, index] = ref.includes('|') ? [] : ref.split(':')
      const recipe = set ? recipes[set][Number(index)] : ref
      return `    { pl: '${pl}', en: '${en}', recipe: '${recipe}' },`
    })
    return `  ${id}: [\n${rows.join('\n')}\n  ],`
  })
  .join('\n')

writeFileSync(
  'src/core/patterns.ts',
  `export interface Pattern {\n  pl: string\n  en: string\n  recipe: string\n}\n\nexport const PATTERNS = {\n${body}\n} satisfies Record<string, Pattern[]>\n`,
)
