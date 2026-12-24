import { FREE_PATTERNS, type FreePattern } from '../core/free-patterns.ts'
import { SIZE, UNIT, score } from '../core/freehand.ts'
import { pathData } from '../core/outline.ts'
import { type Paper, footprint } from '../core/paper.ts'
import { loopsToPath, traceMask } from '../core/trace.ts'
import { sound } from '../game/audio.ts'
import { freeSvg } from '../ui/art.ts'
import { freeTarget } from '../ui/free-target.ts'
import { CHALLENGE_PALETTE, FREE_PALETTE } from '../ui/home.ts'
import type { HudAction } from '../ui/hud.ts'
import { t } from '../ui/i18n.ts'
import { recordChallenge, recordFree, store } from '../ui/store.ts'
import type { Mode, Stage } from './mode.ts'

const LOOK_SECONDS = 5
const BLANK = 'M0 0H8V8H0Z'

const wedge = (paper: Paper) => (paper.folds.length ? pathData(paper.n, footprint(paper)) : undefined)
const nameOf = (pattern: FreePattern) => pattern[store.lang]

function judge({ table }: Stage, pattern: FreePattern): number {
  const { percent, missing } = score(table.paper.mask!, freeTarget(pattern))
  table.setMarks({ missing: loopsToPath(traceMask(missing, SIZE, UNIT)), guide: pattern.path })
  return percent
}

export function practice(stage: Stage, pattern: FreePattern): Mode {
  const { table, hud } = stage
  const following = FREE_PATTERNS[FREE_PATTERNS.indexOf(pattern) + 1]
  const best = () => store.free[pattern.id] ?? 0

  return {
    title: nameOf(pattern),
    free: true,
    start() {
      hud.render({ title: nameOf(pattern), palette: FREE_PALETTE, target: freeSvg(pattern.path), tools: ['undo', 'reset'] })
      table.loadFree(FREE_PALETTE)
    },
    change() {
      const { paper } = table
      hud.counter(t().freeCounter(table.cuts, best()))
      hud.showTarget(freeSvg(pattern.path, wedge(paper)))
      if (paper.folds.length || !table.cuts) {
        hud.score('')
        hud.offer(null)
        hud.note(paper.folds.length ? t().freeCutTip : t().freeFold)
        return
      }
      if (!table.idle || table.view.marks) return
      const percent = judge(stage, pattern)
      const first = !best()
      const record = recordFree(pattern.id, percent)
      hud.score(`${percent}%`)
      hud.counter(t().freeCounter(table.cuts, best()))
      hud.note(record && !first ? `${t().newRecord} ${t().freeScore(percent)}` : t().freeScore(percent))
      hud.offer(following ? { href: `#/free-${following.id}`, label: t().next } : { href: '#/', label: t().back })
      if (record && percent >= 50) sound.win()
      table.view.thump()
    },
  }
}

function finalCut(stage: Stage, onScore: (percent: number) => void) {
  const { table, hud } = stage
  let pattern: FreePattern
  let judged = false
  let stopped = false
  return {
    deal(next: FreePattern) {
      pattern = next
      judged = false
    },
    get judged() {
      return judged
    },
    stop() {
      stopped = true
    },
    ready() {
      hud.enable('unfold', table.cuts > 0 && !judged)
    },
    async unfold() {
      if (!table.cuts || judged || !table.idle) return
      judged = true
      hud.enable('unfold', false)
      const played = pattern
      await table.unfold()
      if (stopped || played !== pattern) return
      const percent = judge(stage, pattern)
      hud.showTarget(freeSvg(pattern.path))
      table.lock()
      table.view.thump()
      onScore(percent)
    },
  }
}

let lastSeen = ''

export function memory(stage: Stage): Mode {
  const { table, hud } = stage
  const options = FREE_PATTERNS.filter((p) => p.id !== lastSeen)
  const pattern = options[Math.floor(Math.random() * options.length)]
  let timer = 0
  let left = LOOK_SECONDS

  const final = finalCut(stage, (percent) => {
    const record = recordChallenge('memory', percent)
    if (record && percent >= 50) sound.win()
    hud.win(
      `${nameOf(pattern)}: ${percent}%`,
      record ? t().newRecord : t().record(`${store.records.memory}%`),
      [{ href: '#/', label: t().back }, { act: 'again', label: t().again }],
    )
  })
  final.deal(pattern)

  const tick = () => {
    if (left) {
      hud.note(t().memorise(left--))
      return
    }
    clearInterval(timer)
    timer = 0
    table.loadFree(CHALLENGE_PALETTE)
    hud.clear(false)
    table.focus()
  }

  return {
    title: t().challenges.memory[0],
    free: true,
    start() {
      lastSeen = pattern.id
      hud.render({
        title: t().challenges.memory[0],
        palette: CHALLENGE_PALETTE,
        target: freeSvg(BLANK),
        caption: t().sheetCaption,
        tools: ['undo', 'reset'],
        unfold: t().unfoldFinal,
        locked: true,
      })
      timer = window.setInterval(tick, 1000)
      table.loadFree(CHALLENGE_PALETTE, { shown: freeTarget(pattern) })
      hud.clear(true)
      tick()
    },
    change() {
      if (timer || final.judged) return
      const { paper } = table
      hud.showTarget(freeSvg(BLANK, wedge(paper)))
      hud.counter(t().cuts(table.cuts))
      hud.note(table.cuts ? t().finalReady : t().memoryCut)
      final.ready()
    },
    unfold: final.unfold,
    stop() {
      clearInterval(timer)
      final.stop()
    },
  }
}

export function gauntlet(stage: Stage): Mode {
  const { table, hud } = stage
  const scores: number[] = []
  const total = FREE_PATTERNS.length

  const final = finalCut(stage, (percent) => {
    scores.push(percent)
    const pattern = FREE_PATTERNS[scores.length - 1]
    const left = total - scores.length
    if (left) {
      if (percent >= 75) sound.win()
      hud.win(`${nameOf(pattern)}: ${percent}%`, t().sheetsLeft(left), [{ act: 'next', label: t().nextSheet }])
      return
    }
    const mean = Math.round(scores.reduce((a, b) => a + b) / total)
    const record = recordChallenge('gauntlet', mean)
    if (record) sound.win()
    const actions: HudAction[] = [{ act: 'again', label: t().again }, { href: '#/', label: t().back }]
    hud.win(
      t().average(mean),
      `${scores.map((s) => `${s}%`).join(', ')}. ${record ? t().newRecord : t().record(`${store.records.gauntlet}%`)}`,
      actions,
    )
  })

  const deal = () => {
    const pattern = FREE_PATTERNS[scores.length]
    final.deal(pattern)
    hud.render({
      title: t().challenges.gauntlet[0],
      palette: CHALLENGE_PALETTE,
      target: freeSvg(pattern.path),
      tools: ['undo'],
      unfold: t().unfoldFinal,
      locked: true,
    })
    table.loadFree(CHALLENGE_PALETTE, { strict: true })
  }

  return {
    title: t().challenges.gauntlet[0],
    free: true,
    start: deal,
    change() {
      if (final.judged) return
      const { paper } = table
      hud.showTarget(freeSvg(FREE_PATTERNS[scores.length].path, wedge(paper)))
      hud.counter(`${t().sheetOf(scores.length + 1, total)}, ${t().cuts(table.cuts)}`)
      hud.note(table.cuts ? t().finalReady : t().gauntletTip)
      final.ready()
    },
    unfold: final.unfold,
    next() {
      if (!final.judged || scores.length === total) return
      deal()
      table.focus()
    },
    stop: final.stop,
  }
}
