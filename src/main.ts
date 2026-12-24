import '@fontsource-variable/brygada-1918/wght.css'
import './style.css'
import { daily, dailySeed } from './core/generate.ts'
import { FREE_PATTERNS } from './core/free-patterns.ts'
import { area } from './core/grid.ts'
import { DAILY_PALETTE, LEVELS, type Palette } from './core/levels.ts'
import { compare } from './core/match.ts'
import { pathData } from './core/outline.ts'
import { type Paper, silhouette } from './core/paper.ts'
import { type Recipe, cook } from './core/recipe.ts'
import { decodePattern, encodePattern } from './core/share.ts'
import { streak } from './core/streak.ts'
import { sound } from './game/audio.ts'
import { Table } from './game/table.ts'
import type { Insets } from './game/view.ts'
import { gauntlet, memory, practice } from './modes/free.ts'
import type { Mode } from './modes/mode.ts'
import { oneCut } from './modes/one-cut.ts'
import { exportSvg, patternSvg } from './ui/art.ts'
import { renderHome } from './ui/home.ts'
import { Hud } from './ui/hud.ts'
import { t } from './ui/i18n.ts'
import { recordSolve, save, store } from './ui/store.ts'

interface Puzzle {
  key: string
  name: string
  palette: Palette
  recipe: Recipe
  target: Uint8Array
  next: string | null
}

const STUDIO: Palette[] = [
  { table: '#f3f5f4', paper: '#c8202e', ink: '#241417' },
  { table: '#f6c23b', paper: '#1b4fa0', ink: '#1a1c33' },
  { table: '#17305e', paper: '#ffd23f', ink: '#ffffff' },
  { table: '#f5b8cf', paper: '#1c614a', ink: '#14281f' },
  { table: '#1c614a', paper: '#f28ab2', ink: '#fff8e6' },
  { table: '#c8202e', paper: '#17131a', ink: '#ffffff' },
]

const SHORT = '(orientation: landscape) and (max-height: 500px)'
const NARROW = '(max-width: 859px)'

const home = document.getElementById('home')!
const game = document.getElementById('game')!
const hud = new Hud(document.getElementById('hud')!)
const table = new Table(
  document.getElementById('canvas') as HTMLCanvasElement,
  document.getElementById('folds')!,
  insets,
  DAILY_PALETTE,
)

const asked = new URLSearchParams(location.search).get('lang')
if (asked === 'pl' || asked === 'en') {
  store.lang = asked
  save()
  history.replaceState(null, '', location.pathname + location.hash)
}

let puzzle: Puzzle | null = null
let hintLevel = 0
let checkedCuts = 0
let studio = { colour: 0, fine: false }
let route = ''
let mode: Mode | null = null

function insets(): Insets {
  const box = (selector: string) => game.querySelector(selector)?.getBoundingClientRect()
  const height = game.clientHeight
  const wide = !matchMedia(NARROW).matches
  const sideBox = box('.card, .studio')
  const dock = box('.dock')
  if (matchMedia(SHORT).matches)
    return { top: box('.bar')?.bottom ?? 0, bottom: 0, left: sideBox?.right ?? 0, right: game.clientWidth - (dock?.left ?? 0) }
  const top = box('.bar')?.bottom ?? 0
  const bottom = height - (box('.tools')?.top ?? height) + 40
  return wide
    ? { top, bottom, left: sideBox?.right ?? 0, right: 0 }
    : { top: sideBox?.bottom ?? top, bottom, left: 0, right: 0 }
}

table.view.obstacles = () => {
  const boxes = [...game.querySelectorAll('.bar, .card, .studio')].map((el) => el.getBoundingClientRect())
  if (matchMedia(SHORT).matches) return [...boxes, game.querySelector('.dock')!.getBoundingClientRect()]
  const { top } = game.querySelector('.tools')!.getBoundingClientRect()
  const middle = game.clientWidth / 2
  return [...boxes, { left: middle - 320, right: middle + 320, top: top - 100, bottom: game.clientHeight }]
}

function todaysPuzzle(): Puzzle {
  const today = new Date()
  const { recipe, target } = daily(today)
  return {
    key: `daily-${dailySeed(today)}`,
    name: t().daily,
    palette: DAILY_PALETTE,
    recipe,
    target,
    next: null,
  }
}

function levelPuzzle(id: string): Puzzle | null {
  const level = LEVELS.find((l) => l.id === id)
  return level
    ? {
        key: level.id,
        name: level.name[store.lang],
        palette: level.chapter.palette,
        recipe: level.recipe,
        target: level.target,
        next: LEVELS[level.index + 1]?.id ?? null,
      }
    : null
}

function openMode(next: Mode) {
  puzzle = null
  mode = next
  show('game')
  mode.start()
  table.focus()
}

function show(screen: 'home' | 'game') {
  document.getElementById('canvas')!.setAttribute('aria-label', mode?.free ? t().freeSheet : t().sheet)
  home.hidden = screen !== 'home'
  game.hidden = screen !== 'game'
  const name = puzzle?.name ?? mode?.title
  document.title = name ? `${name} · Ciach` : t().title
  document.documentElement.lang = store.lang
}

function openPuzzle(next: Puzzle) {
  puzzle = next
  hintLevel = 0
  checkedCuts = 0
  show('game')
  hud.render({
    title: next.name,
    palette: next.palette,
    target: patternSvg(next.recipe.n, next.target),
    tools: ['undo', 'reset', 'hint'],
  })
  table.load(next.recipe.n, next.palette)
  table.focus()
}

function openStudio(code?: string) {
  puzzle = null
  const shared = code ? decodePattern(code) : null
  if (shared) studio.fine = shared.n === 16
  show('game')
  renderStudio()
  table.load(studio.fine ? 16 : 8, STUDIO[studio.colour], shared?.pattern)
  table.focus()
}

function renderStudio() {
  hud.render({
    title: t().studio,
    palette: STUDIO[studio.colour],
    studio: { swatches: STUDIO.map((p) => p.paper), ...studio },
  })
}

const dailyStreak = () => streak((seed) => `daily-${seed}` in store.solved, new Date())

function openHome(from: string) {
  puzzle = null
  show('home')
  table.view.sleep()
  const today = todaysPuzzle()
  renderHome(home, { n: today.recipe.n, target: today.target, key: today.key, streak: dailyStreak() })
  if (from) home.querySelector(`main .band a[href="#/${CSS.escape(from)}"]`)?.scrollIntoView({ block: 'center' })
}

function navigate() {
  mode?.stop?.()
  mode = null
  const next = location.hash.replace(/^#\/?/, '')
  const [page, code] = next.split('/')
  const from = next === route ? '' : route
  if (next !== route) scrollTo(0, 0)
  route = next
  if (page === 'daily') return openPuzzle(todaysPuzzle())
  const stage = { table, hud }
  if (page === 'memory') return openMode(memory(stage))
  if (page === 'onecut') return openMode(oneCut(stage))
  if (page === 'gauntlet') return openMode(gauntlet(stage))
  const pattern =
    page === 'freehand'
      ? (FREE_PATTERNS.find((p) => !store.free[p.id]) ?? FREE_PATTERNS[0])
      : FREE_PATTERNS.find((p) => page === `free-${p.id}`)
  if (pattern) return openMode(practice(stage, pattern))
  if (page === 'studio') return openStudio(code)
  const level = levelPuzzle(page)
  if (level) openPuzzle(level)
  else openHome(from)
}

function tip(paper: Paper): string {
  if (table.keyMode === 'cut') return t().keysCut
  if (!puzzle) return table.keyMode ? t().keysChoose : ''
  if (hintLevel > 1 && table.view.marks) return t().hintCuts
  if (hintLevel === 1) return t().hintFolds
  if (table.keyMode) return t().keysChoose
  if (Object.keys(store.solved).length) return ''
  if (paper.folds.length && table.cuts === checkedCuts) return t().tipCut
  if (paper.folds.length) return t().tipUnfold
  return t().tipFold
}

function matchesHintFolds(paper: Paper) {
  const wanted = puzzle!.recipe.folds
  return (
    paper.folds.length === wanted.length &&
    paper.folds.every((f, i) => f.kind === wanted[i].kind && f.c === wanted[i].c)
  )
}

function hintedCuts(paper: Paper): Uint8Array {
  const goal = silhouette(cook(puzzle!.recipe))
  return silhouette(paper).map((v, i) => (v && !goal[i] ? 1 : 0))
}

table.onChange = () => {
  const { paper } = table
  hud.enable('undo', table.canUndo)
  hud.enable('reset', table.canUndo)
  if (!mode?.unfold) hud.enable('unfold', paper.folds.length > 0)
  if (mode) return mode.change()
  if (!puzzle) {
    hud.note(tip(paper))
    return
  }
  if (table.cuts < checkedCuts) checkedCuts = table.cuts
  hud.counter(t().counter(table.cuts, puzzle.recipe.cuts.length))
  if (hintLevel > 1 && matchesHintFolds(paper)) table.setMarks({ guide: pathData(paper.n, hintedCuts(paper)) })
  if (!paper.folds.length && table.cuts > 0 && table.idle && !table.view.marks) {
    if (check(paper)) return
  } else {
    hud.note(tip(paper))
  }
}

table.onKeys = () => {
  if (mode?.free) return
  if (mode) return mode.change()
  if (table.keyMode === 'cut' || !table.view.marks) hud.note(tip(table.paper))
}

table.onRefuse = (error) => hud.note(t()[error])

function check(paper: Paper): boolean {
  const { match, missing, extra } = compare(paper.n, paper.present, puzzle!.target)
  checkedCuts = table.cuts
  if (match) {
    win()
    return true
  }
  table.setMarks({ missing: pathData(paper.n, missing), guide: pathData(paper.n, extra) })
  const s = t()
  hud.note(area(missing) && area(extra) ? s.diffBoth : area(missing) ? s.diffMissing : s.diffExtra)
  return false
}

function win() {
  const { key, name, recipe, next } = puzzle!
  const s = t()
  const par = recipe.cuts.length
  const { cuts } = table
  recordSolve(key, cuts)
  const isDaily = key.startsWith('daily')
  const result = cuts < par ? s.wonBetter(cuts) : cuts === par ? s.wonPar(cuts) : s.wonOver(cuts, par)
  hud.win(s.won(name), isDaily ? `${result} ${s.streak(dailyStreak())}.` : result, [
    { act: 'again', label: s.again },
    next ? { href: `#/${next}`, label: s.next } : isDaily ? { href: '#/', label: s.back } : { href: '#/studio', label: s.studio },
  ])
  sound.win()
  table.view.thump()
  table.onChange = () => {}
  table.lock()
  table.onChange = onTableChange
}

const onTableChange = table.onChange

async function hint() {
  if (!puzzle || !table.idle) return
  hintLevel++
  const { recipe, target } = puzzle
  hud.showTarget(patternSvg(recipe.n, target, recipe.folds))
  if (hintLevel === 1) {
    hud.note(t().hintFolds)
    return
  }
  hintLevel = 2
  if (!matchesHintFolds(table.paper)) {
    table.reset()
    for (const axis of recipe.folds) await table.fold(axis, true)
  }
  table.setMarks({ guide: pathData(recipe.n, hintedCuts(table.paper)) })
  hud.note(t().hintCuts)
}

function download(name: string, blob: Blob) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

async function savePng(svg: string) {
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1200
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  canvas.toBlob((blob) => blob && download('ciach.png', blob))
}

async function share() {
  const { paper } = table
  route = `studio/${encodePattern(paper.n, paper.present)}`
  history.replaceState(null, '', `#/${route}`)
  try {
    await navigator.clipboard.writeText(location.href)
    hud.note(t().shared)
  } catch {
    hud.note(t().shareFailed)
  }
}

function unfold() {
  if (mode?.unfold) mode.unfold()
  else void table.unfold()
}

function act(name: string, value: string | undefined) {
  const { paper } = table
  const svg = () => exportSvg(paper.n, paper.present, STUDIO[studio.colour])
  switch (name) {
    case 'lang':
      store.lang = store.lang === 'pl' ? 'en' : 'pl'
      save()
      if (route.startsWith('studio')) {
        show('game')
        renderStudio()
        table.refresh()
      } else navigate()
      return
    case 'sound':
      store.sound = !store.sound
      save()
      for (const el of document.querySelectorAll('[data-act="sound"]')) {
        el.textContent = store.sound ? t().soundOn : t().soundOff
        el.setAttribute('aria-pressed', String(store.sound))
      }
      sound.snip()
      return
    case 'undo':
      return void table.undo()
    case 'reset':
      return table.reset()
    case 'unfold':
      return unfold()
    case 'next':
      return mode?.next?.()
    case 'jump':
      return document.getElementById(value!)!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    case 'hint':
      return void hint()
    case 'again':
      return navigate()
    case 'colour':
      studio.colour = Number(value)
      table.view.palette = STUDIO[studio.colour]
      renderStudio()
      return table.refresh()
    case 'grid':
      studio.fine = value === '1'
      renderStudio()
      return table.load(studio.fine ? 16 : 8, STUDIO[studio.colour])
    case 'share':
      return void share()
    case 'svg':
      return download('ciach.svg', new Blob([svg()], { type: 'image/svg+xml' }))
    case 'png':
      return void savePng(svg())
  }
}

document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLElement>('[data-act]')
  if (button) act(button.dataset.act!, button.dataset.value)
})

document.addEventListener('keydown', (e) => {
  if (game.hidden || e.altKey) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    void table.undo()
    return
  }
  if (e.metaKey || e.ctrlKey) return
  if (e.key === 'Escape') location.hash = '#/'
  if (e.key.toLowerCase() === 'z') void table.undo()
  if (e.key.toLowerCase() === (store.lang === 'pl' ? 'r' : 'u')) unfold()
})

if (import.meta.env.DEV) Object.assign(window, { table, levels: LEVELS, mode: () => mode })

addEventListener('hashchange', navigate)
navigate()
