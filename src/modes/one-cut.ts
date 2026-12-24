import { type Rng, generate } from '../core/generate.ts'
import { CHAPTERS } from '../core/levels.ts'
import { compare } from '../core/match.ts'
import { pathData } from '../core/outline.ts'
import { sound } from '../game/audio.ts'
import { patternSvg } from '../ui/art.ts'
import { t } from '../ui/i18n.ts'
import { recordChallenge, store } from '../ui/store.ts'
import type { Mode, Stage } from './mode.ts'

const ROUNDS_PER_FOLD = 3

export function oneCut({ table, hud }: Stage, rng: Rng = Math.random): Mode {
  let series = 0
  let puzzle: ReturnType<typeof generate>
  let cut = false
  let stopped = false

  const deal = () => {
    cut = false
    puzzle = generate({ n: 8, folds: Math.min(3, 1 + Math.floor(series / ROUNDS_PER_FOLD)), cuts: 1 }, rng)
    const { palette } = CHAPTERS[series % CHAPTERS.length]
    hud.render({
      title: t().challenges.onecut[0],
      palette,
      target: patternSvg(8, puzzle.target),
      tools: ['undo'],
      unfold: null,
      locked: true,
    })
    table.load(8, palette, undefined, { strict: true })
  }

  const verdict = async () => {
    cut = true
    await table.unfold()
    if (stopped) return
    const { paper } = table
    const { match, missing, extra } = compare(paper.n, paper.present, puzzle.target)
    if (match) {
      series++
      recordChallenge('onecut', series)
      sound.win()
      table.lock()
      table.view.thump()
      hud.win(t().matches, t().series(series), [{ act: 'next', label: t().next }])
      return
    }
    table.setMarks({ missing: pathData(paper.n, missing), guide: pathData(paper.n, extra) })
    table.lock()
    sound.refuse()
    const best = store.records.onecut ?? 0
    hud.win(t().seriesOver, series && series === best ? `${t().series(series)}. ${t().newRecord}` : `${t().series(series)}. ${t().record(String(best))}`, [
      { href: '#/', label: t().back },
      { act: 'again', label: t().again },
    ])
  }

  return {
    title: t().challenges.onecut[0],
    free: false,
    get answer() {
      return puzzle.recipe
    },
    start: deal,
    change() {
      if (cut) return
      if (table.cuts) return void verdict()
      const { folds } = puzzle.recipe
      hud.counter(`${t().foldsNeeded(folds.length)}. ${t().series(series)}`)
      hud.note(table.keyMode === 'cut' ? t().keysCut : table.keyMode ? t().keysChoose : t().oneCutTip)
    },
    next() {
      if (!cut || !table.cuts) return
      deal()
      table.focus()
    },
    stop() {
      stopped = true
    },
  }
}
