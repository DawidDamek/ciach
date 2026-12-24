import { PATTERNS, type Pattern } from './patterns.ts'
import { type Recipe, cook, parseRecipe } from './recipe.ts'

export interface Palette {
  table: string
  paper: string
  ink: string
}

export interface Level {
  id: string
  index: number
  chapter: Chapter
  name: { pl: string; en: string }
  recipe: Recipe
  target: Uint8Array
}

export interface Chapter {
  id: keyof typeof PATTERNS
  palette: Palette
  levels: Level[]
}

const PALETTES: Record<keyof typeof PATTERNS, Palette> = {
  half: { table: '#f5b8cf', paper: '#c8202e', ink: '#3b0a14' },
  quarter: { table: '#f6c23b', paper: '#1b4fa0', ink: '#1a1c33' },
  diagonal: { table: '#1c614a', paper: '#ffd23f', ink: '#fff8e6' },
  star: { table: '#17305e', paper: '#f28ab2', ink: '#ffffff' },
  strip: { table: '#f47a3c', paper: '#4a1d63', ink: '#2a0d12' },
  master: { table: '#c8202e', paper: '#17131a', ink: '#ffffff' },
}

export const DAILY_PALETTE: Palette = { table: '#bfe0e6', paper: '#c8202e', ink: '#10292e' }

let index = 0

export const CHAPTERS: Chapter[] = (Object.entries(PATTERNS) as [Chapter['id'], Pattern[]][]).map(
  ([id, patterns]) => {
    const chapter: Chapter = { id, palette: PALETTES[id], levels: [] }
    chapter.levels = patterns.map(({ pl, en, recipe }, i) => {
      const parsed = parseRecipe(recipe)
      return {
        id: `${id}-${i + 1}`,
        index: index++,
        chapter,
        name: { pl, en },
        recipe: parsed,
        target: cook(parsed).present,
      }
    })
    return chapter
  },
)

export const LEVELS: Level[] = CHAPTERS.flatMap((c) => c.levels)
