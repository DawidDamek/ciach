import '@fontsource-variable/brygada-1918/wght.css'
import { SIZE, UNIT, type Point } from '../src/core/freehand.ts'
import type { Palette } from '../src/core/levels.ts'
import { loopsToPath, traceMask } from '../src/core/trace.ts'
import { Table } from '../src/game/table.ts'
import { store } from '../src/ui/store.ts'
import { FOLDS, PRESETS } from './cuts.ts'
import { texts } from './text.ts'

const lang = document.documentElement.lang === 'pl' ? 'pl' : 'en'
const s = texts[lang]
const PALETTE: Palette = { table: '#f5b8cf', paper: '#c8202e', ink: '#3b0a14' }
const REACH = 40

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const hero = $('.hero')
const canvas = $<HTMLCanvasElement>('#sheet')
const dock = $('.dock')
const note = $('#note')
const auto = $<HTMLButtonElement>('#auto')
const unfold = $<HTMLButtonElement>('#unfold')
const stacked = matchMedia('(max-width: 859px) and (max-aspect-ratio: 1/1)')

store.lang = lang
store.sound = false

dock.hidden = false

function insets() {
  const frame = hero.getBoundingClientRect()
  const intro = $('.intro').getBoundingClientRect()
  const tools = dock.getBoundingClientRect()
  const top = $('.bar').getBoundingClientRect().bottom - frame.top
  const bottom = frame.bottom - tools.top
  return stacked.matches
    ? { top: intro.bottom - frame.top - 30, bottom: bottom - 34, left: -30, right: -30 }
    : { top: top - 24, bottom: bottom - (frame.height < 560 ? 0 : 34), left: intro.right - frame.left, right: 0 }
}

const table = new Table(canvas, document.createElement('div'), insets, PALETTE)
table.view.obstacles = () => {
  const frame = hero.getBoundingClientRect()
  return [...hero.querySelectorAll('.bar, .intro, .dock')].map((el) => {
    const b = el.getBoundingClientRect()
    return { left: b.left, right: b.right, top: b.top - frame.top, bottom: b.bottom - frame.top }
  })
}

let busy = false
let byHand = false
let finished = false
let preset = 0

function sync() {
  unfold.disabled = busy || (!finished && !table.cuts)
  unfold.textContent = finished ? s.again : s.unfold
  auto.disabled = busy
}

async function deal(quick = false) {
  busy = true
  byHand = false
  finished = false
  sync()
  table.loadFree(PALETTE)
  for (const axis of FOLDS) await table.fold(axis, quick)
  busy = false
  note.textContent = s.ready
  sync()
}

function decorate() {
  const loops = traceMask(table.paper.mask!, SIZE, UNIT)
  const path = loopsToPath(loops.map((l) => l.map(([x, y]): Point => [+x.toFixed(2), +y.toFixed(2)])))
  $('#cutout-path').setAttribute('d', path)
  $('#credit').textContent = byHand ? s.endMine : s.endDefault
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="${PALETTE.paper}" d="${path}"/></svg>`
  $<HTMLLinkElement>('link[rel="icon"]').href = `data:image/svg+xml,${encodeURIComponent(icon)}`
  for (const lace of document.querySelectorAll<HTMLElement>('.lace')) {
    lace.classList.remove('opening')
    void lace.offsetWidth
    lace.classList.add('opening')
  }
}

async function reveal() {
  busy = true
  sync()
  await table.unfold()
  table.lock()
  table.view.thump()
  decorate()
  note.textContent = byHand ? s.done : s.shown
  busy = false
  finished = true
  sync()
}

async function cutForMe() {
  if (busy) return
  if (finished || table.cuts) await deal(true)
  busy = true
  sync()
  for (const path of PRESETS[++preset % PRESETS.length]) await table.play(path)
  await reveal()
}

table.onChange = () => {
  if (busy || finished) return
  if (table.cuts) {
    byHand = true
    note.textContent = s.more
  }
  sync()
}
table.onRefuse = (error) => (note.textContent = s[error])

auto.addEventListener('click', () => void cutForMe())
unfold.addEventListener('click', () => void (finished ? deal() : reveal()))

const blockWhileBusy = (e: Event) => {
  if (busy) e.stopImmediatePropagation()
}
canvas.addEventListener('pointerdown', blockWhileBusy, true)

canvas.addEventListener(
  'touchstart',
  (e) => {
    const box = canvas.getBoundingClientRect()
    const [x0, y0] = table.view.toScreen(0, 0)
    const [x1, y1] = finished ? [x0, y0] : table.view.toScreen(4, 4)
    const { clientX, clientY } = e.touches[0]
    const x = clientX - box.left
    const y = clientY - box.top
    if (x > x0 - REACH && x < x1 + REACH && y > y0 - REACH && y < y1 + REACH) e.preventDefault()
  },
  { passive: false },
)

void deal()

const demo = $<SVGElement>('.grid-demo')
const light = (e: PointerEvent) => {
  const spot = (e.target as Element).closest<SVGElement>('[data-p]')
  if (!spot || spot.classList.contains('lit')) return
  for (const el of demo.querySelectorAll('.lit')) el.classList.remove('lit')
  for (const el of demo.querySelectorAll(`[data-p="${spot.dataset.p}"]`)) el.classList.add('lit')
}
demo.addEventListener('pointerover', light)
demo.addEventListener('pointerdown', light)

const days = $<HTMLOListElement>('#days')
new IntersectionObserver(
  (entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    observer.disconnect()
    void import('./days.ts').then(({ showDays }) => showDays(days, lang))
  },
  { rootMargin: '600px' },
).observe(days)

if (import.meta.env.DEV) Object.assign(window, { table })
