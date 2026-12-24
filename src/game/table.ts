import type { Axis, Vertex } from '../core/grid.ts'
import {
  type Point,
  SIZE,
  UNIT,
  freeCut,
  freePaper,
  freePiece,
  freeSilhouette,
  insideMask,
  nearestOutside,
} from '../core/freehand.ts'
import type { Palette } from '../core/levels.ts'
import { outline, pathData } from '../core/outline.ts'
import {
  type CutError,
  type Paper,
  createPaper,
  cut,
  fallingPiece,
  fold,
  foldAxes,
  footprint,
  inGrid,
  silhouette,
  unfoldOnce,
} from '../core/paper.ts'
import { drag, follow, isComplete, nextStart, same } from '../core/route.ts'
import { loopsToPath, traceMask } from '../core/trace.ts'
import { t } from '../ui/i18n.ts'
import { sound } from './audio.ts'
import { type Insets, type Marks, View } from './view.ts'

interface Moment {
  paper: Paper
  cuts: number
}

const ARROWS: Record<string, Vertex> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
}

const EDGE_REACH = 26
const STEADY = 0.7

const FOLD_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5H11V19H3Z" fill="currentColor"/><path d="M14 5H21V19H14" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.4"/></svg>'

export type Refusal = CutError | 'start'

export interface Rules {
  strict?: boolean
  shown?: Uint8Array
}

export class Table {
  readonly view: View
  cuts = 0
  onChange: () => void = () => {}
  onRefuse: (error: Refusal) => void = () => {}
  onKeys: () => void = () => {}

  private history: Moment[] = []
  private region: Uint8Array
  private free = false
  private strict = false
  private stroke: { region: Uint8Array; points: Point[]; out: boolean; crossed: boolean } | null = null
  private path: Vertex[] | null = null
  private legs: Vertex[][] | null = null
  private byKeyboard = false
  private lastCursor: Vertex = [0, 0]
  private locked = false
  private canvas: HTMLCanvasElement
  private handles: HTMLElement
  private buttons: { axis: Axis; el: HTMLButtonElement }[] = []

  constructor(canvas: HTMLCanvasElement, handles: HTMLElement, insets: () => Insets, palette: Palette) {
    this.canvas = canvas
    this.handles = handles
    this.view = new View(canvas, insets, createPaper(8), palette)
    this.region = silhouette(this.view.paper)
    this.view.onLayout = () => this.placeHandles()
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    canvas.addEventListener('pointerleave', () => {
      if (!this.path) this.setHover(null)
    })
    canvas.addEventListener('keydown', this.key)
    canvas.addEventListener('focus', () => this.byKeyboard && !this.view.busy && this.startKeys())
    document.addEventListener('keydown', () => (this.byKeyboard = true), true)
    document.addEventListener('pointerdown', () => (this.byKeyboard = false), true)
    canvas.addEventListener('blur', () => this.stopKeys())
    new ResizeObserver(() => canvas.clientWidth && this.view.resize()).observe(canvas)
  }

  get paper() {
    return this.view.paper
  }

  get canUndo() {
    return this.history.length > 0
  }

  get idle() {
    return !this.view.busy && !this.locked
  }

  loadFree(palette: Palette, rules: Rules = {}) {
    this.free = true
    const paper = freePaper()
    this.start(rules.shown ? { ...paper, mask: rules.shown } : paper, palette, rules)
  }

  private blank() {
    return this.free ? freePaper() : createPaper(this.paper.n)
  }

  load(n: number, palette: Palette, present?: Uint8Array, rules: Rules = {}) {
    this.free = false
    this.start(createPaper(n, present), palette, rules)
  }

  private start(paper: Paper, palette: Palette, { strict = false, shown }: Rules) {
    this.strict = strict
    this.history = []
    this.cuts = 0
    this.locked = !!shown
    this.path = null
    this.view.load(paper, palette)
    this.view.finished = this.locked
    this.refresh()
  }

  lock() {
    this.locked = true
    this.view.finished = true
    this.refresh()
  }

  setMarks(marks: Marks | null) {
    this.view.marks = marks
    this.view.wake()
  }

  async fold(axis: Axis, quick = false) {
    if (!this.idle) return
    this.remember()
    this.view.marks = null
    sound.fold()
    await this.turn(fold(this.paper, axis), axis, false, quick)
  }

  async unfold() {
    if (!this.idle || !this.paper.folds.length) return
    this.remember()
    this.view.marks = null
    while (this.paper.folds.length) {
      const axis = this.paper.folds[this.paper.folds.length - 1]
      sound.unfold()
      await this.turn(unfoldOnce(this.paper), axis, true)
    }
  }

  async undo() {
    if (!this.idle) return
    const past = this.history.pop()
    if (!past) return
    this.view.marks = null
    const now = this.paper
    this.cuts = past.cuts
    if (past.paper.folds.length === now.folds.length - 1) {
      sound.unfold()
      await this.turn(past.paper, now.folds[now.folds.length - 1], true, true)
      return
    }
    this.view.setPaper(past.paper)
    this.refresh()
  }

  reset() {
    if (this.view.busy) return
    if (this.paper.folds.length || this.cuts) this.remember()
    this.cuts = 0
    this.view.marks = null
    this.view.clearScraps()
    this.view.setPaper(this.blank())
    this.refresh()
  }

  refresh() {
    this.cancel()
    this.region = silhouette(this.paper)
    this.buildHandles()
    if (this.view.cursor) this.startKeys()
    if (this.locked) this.view.cursor = null
    this.view.wake()
    this.onChange()
  }

  private async turn(to: Paper, axis: Axis, unfolding: boolean, quick = false) {
    this.cancel()
    this.view.preview = null
    const refocus = this.handles.contains(document.activeElement)
    this.clearHandles()
    if (refocus) this.focus()
    await this.view.fold(to, axis, unfolding, quick)
    this.refresh()
    if (this.byKeyboard && document.activeElement === this.canvas && !this.view.cursor) this.startKeys()
  }

  private remember() {
    this.history.push({ paper: this.paper, cuts: this.cuts })
  }

  private clearHandles() {
    this.buttons = []
    this.handles.replaceChildren()
  }

  private buildHandles() {
    this.clearHandles()
    if (this.locked) return
    for (const axis of foldAxes(this.paper)) {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `fold fold-${axis.kind}`
      el.innerHTML = FOLD_ICON
      el.setAttribute('aria-label', t().foldBy[axis.kind])
      el.title = t().foldBy[axis.kind]
      const preview = (on: boolean) => {
        this.view.preview = on ? axis : null
        this.view.wake()
      }
      el.addEventListener('pointerenter', () => preview(true))
      el.addEventListener('pointerleave', () => preview(false))
      el.addEventListener('focus', () => preview(true))
      el.addEventListener('blur', () => preview(false))
      el.addEventListener('click', () => void this.fold(axis))
      this.handles.append(el)
      this.buttons.push({ axis, el })
    }
  }

  private placeHandles() {
    if (!this.buttons.length) return
    const { n } = this.paper
    const shape = footprint(this.paper)
    for (const { axis, el } of this.buttons) {
      const [[x, y], [dx, dy]] = handleSpot(n, shape, axis)
      const [sx, sy] = this.view.toScreen(x, y)
      el.style.translate = `${sx + dx * 34}px ${sy + dy * 34}px`
    }
  }

  private nearestStart(px: number, py: number, reach: number): Vertex | null {
    let best: Vertex | null = null
    let bestDistance = reach
    for (const v of this.view.cutStarts()) {
      const [sx, sy] = this.view.toScreen(v[0], v[1])
      const d = Math.hypot(sx - px, sy - py)
      if (d < bestDistance) {
        bestDistance = d
        best = v
      }
    }
    return best
  }

  private setHover(v: Vertex | null) {
    if (this.free) return void (this.canvas.style.cursor = 'crosshair')
    const before = this.view.hover
    if (before === v || (before && v && before[0] === v[0] && before[1] === v[1])) return
    this.view.hover = v
    this.canvas.style.cursor = v ? 'crosshair' : ''
    this.view.wake()
  }

  private local(e: PointerEvent): [number, number] {
    const box = this.canvas.getBoundingClientRect()
    return [e.clientX - box.left, e.clientY - box.top]
  }

  private down = (e: PointerEvent) => {
    if (!this.idle || e.button !== 0) return
    const reach = Math.max(e.pointerType === 'touch' ? 34 : 22, this.view.cellSize * 0.5)
    const start = this.nearestStart(...this.local(e), reach)
    this.legs = null
    this.view.cursor = null
    this.onKeys()
    if (this.free) return this.startStroke(e)
    if (!start) return this.cancel()
    this.canvas.setPointerCapture(e.pointerId)
    this.path = [start]
    this.view.marks = null
    this.setHover(start)
    this.showTrail()
  }

  private move = (e: PointerEvent) => {
    if (this.free) {
      if (this.stroke) this.extendStroke(e)
      return
    }
    const [px, py] = this.local(e)
    if (!this.path) {
      if (this.idle) this.setHover(this.nearestStart(px, py, Math.max(18, this.view.cellSize * 0.4)))
      return
    }
    const before = this.path.join()
    this.path = drag(this.paper.n, this.region, this.path, this.view.toCell(px, py))
    if (this.path.join() === before) return
    sound.tick()
    this.showTrail()
  }

  private showTrail() {
    const path = this.path!
    const piece = isComplete(this.paper.n, this.region, path) ? fallingPiece(this.paper.n, this.region, path) : null
    this.view.trail = { path: [...path], piece: piece && pathData(this.paper.n, piece) }
    this.view.wake()
  }

  private up = (e: PointerEvent) => {
    if (this.free) return this.endStroke(e)
    const path = this.path
    this.cancel()
    if (path && path.length > 1) this.finish(path)
  }

  private finish(path: Vertex[]) {
    const result = isComplete(this.paper.n, this.region, path)
      ? cut(this.paper, path)
      : { ok: false as const, error: 'open' as const }
    if (!result.ok) return this.refuse(result.error)
    this.countCut()
    this.view.dropPiece(this.paper, outline(this.paper.n, result.piece))
    this.view.setPaper(result.paper)
    this.refresh()
  }

  private countCut() {
    this.remember()
    if (this.strict) this.history = []
    this.cuts++
    sound.snip()
    navigator.vibrate?.(12)
  }

  private startStroke(e: PointerEvent) {
    const region = freeSilhouette(this.paper)
    const at = this.view.toCell(...this.local(e))
    const start = nearestOutside(region, at, EDGE_REACH / this.view.cellSize)
    if (!start) {
      this.cancel()
      return this.refuse('start')
    }
    this.canvas.setPointerCapture(e.pointerId)
    this.stroke = { region, points: [start], out: true, crossed: false }
    if (insideMask(region, at)) this.addPoint(at)
    this.view.marks = null
    this.showStroke()
  }

  private extendStroke(e: PointerEvent) {
    const events = e.getCoalescedEvents?.() ?? []
    for (const sample of events.length ? events : [e]) {
      const [x, y] = this.view.toCell(...this.local(sample))
      const [lx, ly] = this.stroke!.points[this.stroke!.points.length - 1]
      if (Math.hypot(x - lx, y - ly) * this.view.cellSize < 3) continue
      this.addPoint([lx + (x - lx) * STEADY, ly + (y - ly) * STEADY])
    }
    this.showStroke()
  }

  private addPoint(point: Point) {
    const stroke = this.stroke!
    stroke.points.push(point)
    const out = !insideMask(stroke.region, point)
    if (out && !stroke.out) {
      stroke.crossed = true
      this.strokePiece = null
    }
    if (!out && stroke.points.length % 9 === 0) sound.tick()
    stroke.out = out
  }

  private strokePiece: string | null = null

  private showStroke() {
    const { region, points, out, crossed } = this.stroke!
    if (!out || !crossed) this.strokePiece = null
    else if (this.strokePiece === null) {
      const piece = freePiece(region, points)
      this.strokePiece = piece ? loopsToPath(traceMask(piece, SIZE, UNIT)) : ''
    }
    this.view.trail = { path: [...points], piece: this.strokePiece || null }
    this.view.wake()
  }

  private endStroke(e: PointerEvent) {
    const { stroke } = this
    if (!stroke) return
    const at = this.view.toCell(...this.local(e))
    this.addPoint(at)
    const end = nearestOutside(stroke.region, at, EDGE_REACH / this.view.cellSize)
    if (end) stroke.points.push(end)
    this.finishStroke()
  }

  async play(points: Point[]) {
    if (!this.idle || !this.free) return
    const line = evenly(points, 0.12)
    const stroke = { region: freeSilhouette(this.paper), points: [line[0]], out: true, crossed: false }
    this.stroke = stroke
    this.view.marks = null
    for (let i = 1; i < line.length; i += 2) {
      for (const p of line.slice(i, i + 2)) this.addPoint(p)
      this.showStroke()
      await new Promise(requestAnimationFrame)
      if (this.stroke !== stroke) return
    }
    this.finishStroke()
  }

  private finishStroke() {
    const stroke = this.stroke!
    this.cancel()
    if (!stroke.points.some((p) => insideMask(stroke.region, p))) return
    const result = freeCut(this.paper, stroke.points)
    if (!result.ok) return this.refuse(result.error)
    this.countCut()
    this.view.dropPiece(this.paper, traceMask(result.piece, SIZE, UNIT))
    this.view.setPaper(result.paper)
    this.refresh()
  }

  private refuse(error: Refusal) {
    sound.refuse()
    this.view.shake()
    this.onRefuse(error)
  }

  get keyMode(): 'choose' | 'cut' | null {
    return this.legs ? 'cut' : this.view.cursor ? 'choose' : null
  }

  focus() {
    this.canvas.focus({ preventScroll: true })
  }

  private startKeys() {
    if (this.locked || this.legs) return
    const starts = this.view.cutStarts()
    if (!starts.length) return
    const [x, y] = this.lastCursor
    const distance = (v: Vertex) => Math.hypot(v[0] - x, v[1] - y)
    this.setCursor(starts.reduce((best, v) => (distance(v) < distance(best) ? v : best)))
    this.onKeys()
  }

  private stopKeys() {
    this.cancel()
    this.view.cursor = null
    this.view.wake()
    this.onKeys()
  }

  private setCursor(v: Vertex) {
    this.view.cursor = this.lastCursor = v
    this.view.wake()
  }

  private key = (e: KeyboardEvent) => {
    if (!this.idle || e.metaKey || e.ctrlKey || e.altKey) return
    const arrow = ARROWS[e.key]
    if (arrow) {
      e.preventDefault()
      if (this.view.cursor) this.moveCursor(arrow)
      else this.startKeys()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (e.repeat) return
      if (this.view.cursor) this.mark()
      else this.startKeys()
    } else if (this.legs && (e.key === 'Escape' || e.key === 'Backspace')) {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Backspace' && this.legs.length > 1) {
        this.legs.pop()
        const path = this.legs[this.legs.length - 1]
        this.setCursor(path[path.length - 1])
        this.drawLeg()
      } else {
        this.cancel()
        this.startKeys()
      }
    }
  }

  private moveCursor(arrow: Vertex) {
    const at = this.view.cursor!
    if (!this.legs) {
      this.setCursor(nextStart(this.view.cutStarts(), at, arrow))
      sound.tick()
      return
    }
    const next: Vertex = [at[0] + arrow[0], at[1] + arrow[1]]
    if (!inGrid(this.paper.n, next[0], next[1])) return
    this.setCursor(next)
    this.drawLeg()
    sound.tick()
  }

  private drawLeg() {
    const { n } = this.paper
    this.path = follow(n, this.region, this.legs![this.legs!.length - 1], this.view.cursor!)
    this.showTrail()
  }

  private mark() {
    const cursor = this.view.cursor!
    if (!this.legs) {
      this.legs = [[cursor]]
      this.view.marks = null
      this.drawLeg()
      this.onKeys()
      return
    }
    const path = this.path!
    const reached = same(path[path.length - 1], cursor)
    if (!reached) return this.refuse('open')
    if (!isComplete(this.paper.n, this.region, path)) {
      if (path.length > this.legs[this.legs.length - 1].length) this.legs.push(path)
      sound.tick()
      return
    }
    this.cancel()
    this.finish(path)
    if (this.keyMode === null) this.startKeys()
  }

  private cancel = () => {
    this.path = null
    this.legs = null
    this.stroke = null
    this.strokePiece = null
    this.view.trail = null
    this.setHover(null)
    this.view.wake()
  }
}

function evenly(points: Point[], step: number): Point[] {
  const out = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step))
    for (let k = 1; k <= parts; k++) out.push([ax + ((bx - ax) * k) / parts, ay + ((by - ay) * k) / parts])
  }
  return out
}

function handleSpot(n: number, shape: Uint8Array, axis: Axis): [[number, number], [number, number]] {
  const r = Math.SQRT1_2
  const { c } = axis
  const [origin, step] = (
    {
      v: [[c, 0], [0, -1]],
      h: [[0, c], [-1, 0]],
      d: [[0, c], [-r, -r]],
      a: [[c, 0], [r, -r]],
    } as const
  )[axis.kind]
  for (let s = 2 * n; s > -2 * n; s -= 0.125) {
    const x = origin[0] + step[0] * s
    const y = origin[1] + step[1] * s
    if (inside(n, shape, x - step[0] * 0.1 + step[1] * 0.02, y - step[1] * 0.1 - step[0] * 0.02))
      return [[x, y], [step[0], step[1]]]
  }
  return [[origin[0], origin[1]], [step[0], step[1]]]
}

function inside(n: number, shape: Uint8Array, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= n || y >= n) return false
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  const dx = x - cx - 0.5
  const dy = y - cy - 0.5
  const q = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0
  return shape[(cy * n + cx) * 4 + q] === 1
}
