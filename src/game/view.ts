import { type Axis, type Vertex, reflect, tri, triCount } from '../core/grid.ts'
import type { Palette } from '../core/levels.ts'
import { type Part, SIZE, UNIT, layersSeen } from '../core/freehand.ts'
import { pathData } from '../core/outline.ts'
import { type Paper, createPaper, cutStarts, foldedEdges, footprint, isMoving, silhouette } from '../core/paper.ts'
import { type Loop, loopsToPath, traceMask } from '../core/trace.ts'

const BACK = '#fbf8f1'
const calm = matchMedia('(prefers-reduced-motion: reduce)')

interface Face {
  front: Path2D
  back: Path2D
  all: Path2D
}

interface FoldAnimation {
  from: Paper
  to: Paper
  axis: Axis
  still: Face
  before: Face
  after: Face
  unfolding: boolean
  start: number
  duration: number
  done: () => void
}

interface Spot {
  x: number
  y: number
  scale: number
}

interface Scrap {
  path: Path2D
  colour: string
  cx: number
  cy: number
  from: Spot
  to: Spot
  spin: number
  flips: number
  start: number
  duration: number
}

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Trail {
  path: Vertex[]
  piece: string | null
}

export interface Marks {
  missing?: string
  guide?: string
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3

export class View {
  paper: Paper
  palette: Palette
  trail: Trail | null = null
  hover: Vertex | null = null
  cursor: Vertex | null = null
  preview: Axis | null = null
  marks: Marks | null = null
  finished = false
  onLayout: () => void = () => {}
  obstacles: () => Box[] = () => []

  private ctx: CanvasRenderingContext2D
  private camera = { x: 0, y: 0, scale: 0 }
  private anim: FoldAnimation | null = null
  private scraps: Scrap[] = []
  private creases: [number, number][][] = []
  private faces = new WeakMap<Paper, Face>()
  private spines = new WeakMap<Paper, [number, number][][]>()
  private starts = new WeakMap<Paper, Vertex[]>()
  private grain: CanvasPattern
  private frame = 0
  private last = 0
  private shakeStart = -1e4
  private thumpStart = -1e4
  private width = 0
  private height = 0
  private canvas: HTMLCanvasElement
  private insets: () => Insets

  constructor(canvas: HTMLCanvasElement, insets: () => Insets, paper: Paper, palette: Palette) {
    this.canvas = canvas
    this.insets = insets
    this.ctx = canvas.getContext('2d')!
    this.paper = paper
    this.palette = palette
    this.grain = makeGrain(this.ctx)
  }

  load(paper: Paper, palette: Palette) {
    this.anim = null
    this.paper = paper
    this.palette = palette
    this.finished = false
    this.trail = this.cursor = this.hover = this.preview = this.marks = null
    this.scraps = []
    this.creases = []
    this.camera.scale = 0
    this.resize()
  }

  resize() {
    const dpr = Math.min(devicePixelRatio, 2)
    this.width = this.canvas.clientWidth
    this.height = this.canvas.clientHeight
    this.scraps = []
    this.canvas.width = Math.round(this.width * dpr)
    this.canvas.height = Math.round(this.height * dpr)
    this.wake()
  }

  wake() {
    if (!this.frame) {
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.tick)
    }
  }

  sleep() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  get busy() {
    return this.anim !== null
  }

  toCell(px: number, py: number): [number, number] {
    const { x, y, scale } = this.camera
    return [(px - this.width / 2) / scale + x, (py - this.height / 2) / scale + y]
  }

  toScreen(x: number, y: number): [number, number] {
    return [
      (x - this.camera.x) * this.camera.scale + this.width / 2,
      (y - this.camera.y) * this.camera.scale + this.height / 2,
    ]
  }

  get cellSize() {
    return this.camera.scale
  }

  setPaper(paper: Paper) {
    this.paper = paper
    this.wake()
  }

  fold(to: Paper, axis: Axis, unfolding: boolean, quick = false): Promise<void> {
    const folded = unfolding ? this.paper : to
    const open = unfolding ? to : this.paper
    const moving = (t: number) => isMoving(open.n, axis, open.pos[t])
    if (unfolding) this.creases = creaseLines(folded.folds)
    const from = this.paper
    this.paper = to
    return new Promise((resolve) => {
      this.anim = {
        from,
        to,
        axis,
        still: open.mask ? freeFace(open, { axis, moving: false }) : makeFace(open, (t) => !moving(t)),
        before: open.mask ? freeFace(open, { axis, moving: true }) : makeFace(open, moving),
        after: folded.mask ? freeFace(folded, 'flap') : makeFace(folded, moving),
        unfolding,
        start: performance.now(),
        duration: calm.matches ? 1 : quick ? 300 : 440,
        done: resolve,
      }
      this.wake()
    })
  }

  dropPiece(paper: Paper, loops: Loop[]) {
    const { n } = paper
    const path = new Path2D(loopsToPath(loops))
    const points = loops.flat()
    const cx = points.reduce((s, p) => s + p[0], 0) / points.length
    const cy = points.reduce((s, p) => s + p[1], 0) / points.length
    const [x, y] = this.toScreen(cx, cy)
    const from = { x, y, scale: this.camera.scale }
    const scale = this.goal(createPaper(n)).scale * 0.7
    const radius = Math.max(...points.map((p) => Math.hypot(p[0] - cx, p[1] - cy))) * scale
    const obstacles = this.obstacles()
    const now = performance.now()
    for (let i = 0; i < 2 ** paper.folds.length; i++) {
      this.scraps.push({
        path,
        colour: i % 2 ? BACK : this.palette.paper,
        cx,
        cy,
        from,
        to: { ...this.restingPlace(radius, obstacles), scale },
        spin: (Math.random() - 0.5) * 9,
        flips: 1 + Math.floor(Math.random() * 3),
        start: now + i * 22,
        duration: calm.matches ? 1 : 850 + Math.random() * 500,
      })
    }
    this.scraps = this.scraps.slice(-90)
    this.wake()
  }

  private restingPlace(radius: number, obstacles: Box[]): { x: number; y: number } {
    const { x, y, scale } = this.goal(createPaper(this.paper.n))
    const half = (this.paper.n / 2) * scale + 8
    const cx = this.width / 2 + (this.paper.n / 2 - x) * scale
    const cy = this.height / 2 + (this.paper.n / 2 - y) * scale
    const sheet = { left: cx - half, right: cx + half, top: cy - half, bottom: cy + half }
    for (let i = 0; i < 60; i++) {
      const at = { x: Math.random() * this.width, y: Math.random() * this.height }
      const free = [sheet, ...obstacles].every(
        (b) => at.x + radius < b.left || at.x - radius > b.right || at.y + radius < b.top || at.y - radius > b.bottom,
      )
      if (free) return at
    }
    const angle = Math.random() * Math.PI * 2
    const reach = Math.hypot(this.width, this.height) / 2 + radius
    return { x: this.width / 2 + Math.cos(angle) * reach, y: this.height / 2 + Math.sin(angle) * reach }
  }

  clearScraps() {
    this.scraps = []
    this.creases = []
    this.wake()
  }

  shake() {
    this.shakeStart = performance.now()
    this.wake()
  }

  thump() {
    this.thumpStart = performance.now()
    this.wake()
  }

  cutStarts(): Vertex[] {
    let found = this.starts.get(this.paper)
    if (!found) {
      found = this.paper.mask ? [] : cutStarts(this.paper.n, silhouette(this.paper))
      this.starts.set(this.paper, found)
    }
    return found
  }

  private goal(paper = this.paper) {
    const { n } = paper
    const cells = footprint(paper)
    let x0 = n
    let y0 = n
    let x1 = 0
    let y1 = 0
    for (let t = 0; t < cells.length; t++) {
      if (!cells[t]) continue
      const x = (t >> 2) % n
      const y = Math.floor((t >> 2) / n)
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
    }
    const pad = this.insets()
    const tight = this.height < 500
    const above = 58
    const below = tight ? 14 : 58
    const beside = 58
    const w = Math.max(80, this.width - pad.left - pad.right - 2 * beside)
    const h = Math.max(80, this.height - pad.top - pad.bottom - above - below)
    const base = Math.min(w, h) / n
    const scale = Math.min(w / (x1 - x0), h / (y1 - y0), base * 1.9)
    return {
      x: (x0 + x1) / 2 - (pad.left - pad.right) / 2 / scale,
      y: (y0 + y1) / 2 - (pad.top + above - pad.bottom - below) / 2 / scale,
      scale,
    }
  }

  private tick = (now: number) => {
    this.frame = 0
    const dt = Math.min(64, now - this.last)
    this.last = now
    const goal = this.goal()
    const cam = this.camera
    if (cam.scale === 0 || calm.matches) Object.assign(cam, goal)
    const k = 1 - Math.exp(-dt * 0.009)
    cam.x += (goal.x - cam.x) * k
    cam.y += (goal.y - cam.y) * k
    cam.scale += (goal.scale - cam.scale) * k
    const settling =
      Math.abs(goal.scale - cam.scale) > 0.02 ||
      Math.hypot(goal.x - cam.x, goal.y - cam.y) * cam.scale > 0.3
    if (!settling) Object.assign(cam, goal)

    this.draw(now)
    this.onLayout()

    const anim = this.anim
    if (anim && now - anim.start >= anim.duration) {
      this.anim = null
      anim.done()
      this.wake()
    }
    const active =
      settling ||
      this.anim ||
      now - this.shakeStart < 400 ||
      now - this.thumpStart < 500 ||
      this.scraps.some((s) => now < s.start + s.duration)
    if (active) this.wake()
  }

  private draw(now: number) {
    const { ctx, camera, palette } = this
    const dpr = this.canvas.width / this.width
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = palette.table
    ctx.fillRect(0, 0, this.width, this.height)
    ctx.fillStyle = this.grain
    ctx.fillRect(0, 0, this.width, this.height)

    const shakeT = (now - this.shakeStart) / 400
    const shake = shakeT < 1 && !calm.matches ? Math.sin(shakeT * 26) * 7 * (1 - shakeT) : 0
    const thumpT = (now - this.thumpStart) / 500
    const thump = thumpT < 1 && !calm.matches ? 1 + Math.sin(thumpT * Math.PI) * 0.045 : 1

    this.drawScraps(now, false)
    ctx.save()
    ctx.translate(this.width / 2 + shake, this.height / 2)
    ctx.scale(camera.scale, camera.scale)
    ctx.translate(-camera.x, -camera.y)

    if (thump !== 1) {
      ctx.translate(camera.x, camera.y)
      ctx.scale(thump, thump)
      ctx.translate(-camera.x, -camera.y)
    }
    if (this.anim) this.drawFolding(this.anim, now)
    else this.drawStill()
    ctx.restore()
    this.drawScraps(now, true)
  }

  private face(paper: Paper): Face {
    let face = this.faces.get(paper)
    if (!face) this.faces.set(paper, (face = paper.mask ? freeFace(paper, 'all') : makeFace(paper, () => true)))
    return face
  }

  private drawFace(face: Face, layers: number, lift = 0) {
    const { ctx, palette } = this
    const px = 1 / this.camera.scale
    ctx.save()
    ctx.shadowColor = 'rgb(0 0 0 / .3)'
    ctx.shadowBlur = 10 + lift * 26
    ctx.shadowOffsetY = 3 + lift * 16
    ctx.fillStyle = shade(palette.paper, 0.72)
    ctx.fill(face.all, 'evenodd')
    ctx.restore()
    for (let i = Math.min(layers, 8) - 1; i > 0; i--) {
      ctx.save()
      ctx.translate(0, i * 1.1 * px)
      ctx.fillStyle = i % 2 ? shade(BACK, 0.86) : shade(palette.paper, 0.8)
      ctx.fill(face.all, 'evenodd')
      ctx.restore()
    }
    ctx.fillStyle = BACK
    ctx.fill(face.back, 'evenodd')
    ctx.fillStyle = palette.paper
    ctx.fill(face.front, 'evenodd')
    ctx.lineWidth = px
    ctx.strokeStyle = 'rgb(0 0 0 / .13)'
    ctx.stroke(face.back)
    ctx.stroke(face.front)
  }

  private drawFolding(anim: FoldAnimation, now: number) {
    const { ctx } = this
    const raw = Math.min(1, (now - anim.start) / anim.duration)
    const t = anim.unfolding ? 1 - ease(raw) : ease(raw)
    const angle = t * Math.PI
    const squash = Math.cos(angle)
    const lift = Math.sin(angle)
    const closed = anim.unfolding ? anim.from : anim.to
    this.drawFace(anim.still, 2 ** (closed.folds.length - 1))
    ctx.save()
    squashAlong(ctx, anim.axis, Math.max(0.001, Math.abs(squash)), 1 + lift * 0.07)
    const face = squash > 0 ? anim.before : anim.after
    this.drawFace(face, 1, lift)
    ctx.fillStyle = `rgb(0 0 0 / ${0.22 * lift})`
    ctx.fill(face.all, 'evenodd')
    ctx.restore()
  }

  private drawStill() {
    const { ctx, paper, palette } = this
    const px = 1 / this.camera.scale
    const face = this.face(paper)
    this.drawFace(face, 2 ** paper.folds.length)

    if (paper.folds.length) this.drawSpine(face)

    if (!paper.folds.length && this.creases.length) {
      ctx.save()
      ctx.clip(face.all, 'evenodd')
      ctx.lineWidth = 1.5 * px
      ctx.strokeStyle = 'rgb(0 0 0 / .14)'
      this.strokeLines(this.creases)
      ctx.restore()
    }

    if (this.preview) this.drawFoldPreview(this.preview, face)
    if (this.marks) this.drawMarks(this.marks)

    const { trail } = this
    if (trail?.piece) {
      ctx.save()
      ctx.globalAlpha = 0.72
      ctx.fillStyle = palette.table
      ctx.fill(new Path2D(trail.piece), 'evenodd')
      ctx.restore()
    }
    if (trail && !paper.mask) this.drawLattice()
    if (!this.finished) this.drawStarts()
    if (trail) this.drawTrail(trail)
    const head = trail?.path[trail.path.length - 1]
    if (this.cursor && String(head) !== String(this.cursor)) this.drawCursor(this.cursor)
  }

  private drawSpine(face: Face) {
    const { ctx, paper, palette } = this
    let edges = this.spines.get(paper)
    if (!edges) {
      edges = foldedEdges(paper).map((edge) => edge.map(([x, y]): [number, number] => [x, y]))
      this.spines.set(paper, edges)
    }
    ctx.save()
    ctx.clip(face.all, 'evenodd')
    ctx.lineCap = 'square'
    ctx.lineWidth = 18 / this.camera.scale
    ctx.strokeStyle = shade(palette.paper, 0.78)
    this.strokeLines(edges)
    ctx.restore()
  }

  private drawFoldPreview(axis: Axis, face: Face) {
    const { ctx, paper } = this
    const px = 1 / this.camera.scale
    const flap = new Uint8Array(triCount(paper.n))
    for (const p of paper.pos) if (isMoving(paper.n, axis, p)) flap[p] = 1
    ctx.save()
    ctx.clip(face.all, 'evenodd')
    ctx.fillStyle = 'rgb(0 0 0 / .16)'
    ctx.fill(new Path2D(pathData(paper.n, flap)), 'evenodd')
    ctx.lineWidth = 2.5 * px
    ctx.setLineDash([9 * px, 6 * px])
    ctx.strokeStyle = '#fff'
    this.strokeLines([axisLine(axis)])
    ctx.lineDashOffset = 7.5 * px
    ctx.strokeStyle = '#1a1416'
    this.strokeLines([axisLine(axis)])
    ctx.restore()
  }

  private drawMarks({ missing, guide }: Marks) {
    const { ctx, palette, paper } = this
    const { n } = paper
    const px = 1 / this.camera.scale
    if (missing) {
      const shape = new Path2D(missing)
      ctx.save()
      ctx.clip(shape, 'evenodd')
      ctx.strokeStyle = palette.paper
      ctx.lineWidth = 1.5 * px
      ctx.beginPath()
      for (let i = -n; i < 2 * n; i += 7 * px) {
        ctx.moveTo(i, 0)
        ctx.lineTo(i + n, n)
        ctx.moveTo(i, 0)
        ctx.lineTo(i - n, n)
      }
      ctx.stroke()
      ctx.restore()
    }
    if (guide) {
      const shape = new Path2D(guide)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineWidth = 5.5 * px
      ctx.strokeStyle = '#1a1416'
      ctx.setLineDash([0.01, 9 * px])
      ctx.stroke(shape)
      ctx.lineWidth = 2.5 * px
      ctx.strokeStyle = '#fff'
      ctx.stroke(shape)
      ctx.restore()
    }
  }

  private drawLattice() {
    const { ctx, paper } = this
    const { n } = paper
    const px = 1 / this.camera.scale
    const region = silhouette(paper)
    ctx.fillStyle = 'rgb(128 128 128 / .75)'
    for (let y = 0; y <= n; y++) {
      for (let x = 0; x <= n; x++) {
        const t = tri(n, x, y, 0)
        const u = tri(n, x - 1, y - 1, 1)
        if ((t < 0 || !region[t]) && (u < 0 || !region[u])) continue
        ctx.beginPath()
        ctx.arc(x, y, 1.8 * px, 0, 7)
        ctx.fill()
      }
    }
  }

  private drawStarts() {
    const { ctx } = this
    const px = 1 / this.camera.scale
    const small = this.camera.scale < 30 ? 2.6 : 3.6
    ctx.lineWidth = 1.5 * px
    for (const [x, y] of this.cutStarts()) {
      const hot = this.hover && this.hover[0] === x && this.hover[1] === y
      ctx.beginPath()
      ctx.arc(x, y, (hot ? 8 : small) * px, 0, 7)
      ctx.fillStyle = '#fff'
      ctx.strokeStyle = '#1a1416'
      ctx.fill()
      ctx.stroke()
    }
  }

  private drawCursor([x, y]: Vertex) {
    const { ctx } = this
    const px = 1 / this.camera.scale
    ctx.beginPath()
    ctx.arc(x, y, 13 * px, 0, 7)
    ctx.lineWidth = 7 * px
    ctx.strokeStyle = '#1a1416'
    ctx.stroke()
    ctx.lineWidth = 3.5 * px
    ctx.strokeStyle = '#fff'
    ctx.stroke()
  }

  private drawTrail({ path }: Trail) {
    const { ctx } = this
    const px = 1 / this.camera.scale
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.lineWidth = 6 * px
    ctx.strokeStyle = '#1a1416'
    this.strokeLines([path as [number, number][]])
    ctx.lineWidth = 2.5 * px
    ctx.strokeStyle = '#fff'
    this.strokeLines([path as [number, number][]])
    ctx.restore()
    const tip = path[path.length - 1]
    const prev = path[Math.max(0, path.length - (this.paper.mask ? 5 : 2))]
    const turned = path.length > 1
    const angle = turned ? Math.atan2(tip[1] - prev[1], tip[0] - prev[0]) : 0
    ctx.save()
    ctx.translate(tip[0], tip[1])
    ctx.scale(px, px)
    ctx.rotate(angle)
    drawScissors(ctx, (this.paper.mask ? Math.floor(path.length / 5) : path.length) % 2 ? 0.42 : 0.12)
    ctx.restore()
  }

  private strokeLines(lines: [number, number][][]) {
    const { ctx } = this
    ctx.beginPath()
    for (const line of lines) line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }

  private drawScraps(now: number, flying: boolean) {
    const { ctx } = this
    for (const s of this.scraps) {
      const t = Math.max(0, Math.min(1, (now - s.start) / s.duration))
      if (t < 1 !== flying) continue
      const e = easeOut(t)
      const arc = Math.sin(t * Math.PI)
      ctx.save()
      ctx.translate(s.from.x + (s.to.x - s.from.x) * e, s.from.y + (s.to.y - s.from.y) * e)
      ctx.rotate(s.spin * e)
      const size = (s.from.scale + (s.to.scale - s.from.scale) * e) * (1 + arc * 0.25)
      ctx.scale(size, size * Math.max(0.08, Math.abs(Math.cos(s.flips * Math.PI * e))))
      ctx.translate(-s.cx, -s.cy)
      ctx.shadowColor = 'rgb(0 0 0 / .25)'
      ctx.shadowBlur = 5 + arc * 14
      ctx.shadowOffsetY = 2 + arc * 14
      ctx.fillStyle = s.colour
      ctx.fill(s.path, 'evenodd')
      ctx.restore()
    }
  }
}

function freeFace(paper: Paper, part: Part): Face {
  const { front, back } = layersSeen(paper, part)
  const all = front.map((v, i) => v | back[i])
  const [f, b, a] = [front, back, all].map((m) => new Path2D(loopsToPath(traceMask(m, SIZE, UNIT))))
  return { front: f, back: b, all: a }
}

function makeFace(paper: Paper, include: (t: number) => boolean): Face {
  const total = triCount(paper.n)
  const top = new Int32Array(total).fill(-1)
  for (let t = 0; t < total; t++) {
    if (!paper.present[t] || !include(t)) continue
    const p = paper.pos[t]
    if (top[p] < 0 || paper.z[t] > paper.z[top[p]]) top[p] = t
  }
  const pathOf = (want: (t: number) => boolean) =>
    new Path2D(pathData(paper.n, Uint8Array.from(top, (t) => (t >= 0 && want(t) ? 1 : 0))))
  return {
    front: pathOf((t) => !paper.flipped[t]),
    back: pathOf((t) => paper.flipped[t] === 1),
    all: pathOf(() => true),
  }
}

function axisLine(axis: Axis): [number, number][] {
  const { kind, c } = axis
  const far = 64
  if (kind === 'v') return [[c, -far], [c, far]]
  if (kind === 'h') return [[-far, c], [far, c]]
  if (kind === 'd') return [[-far, c - far], [far, c + far]]
  return [[-far, c + far], [far, c - far]]
}

function creaseLines(folds: readonly Axis[]): [number, number][][] {
  let lines: [number, number][][] = []
  for (const axis of [...folds].reverse()) {
    const mirrored = lines.map((line) => line.map(([x, y]) => reflect(axis, x, y)))
    lines = [...lines, ...mirrored, axisLine(axis)]
  }
  return lines
}

function squashAlong(ctx: CanvasRenderingContext2D, axis: Axis, across: number, along: number) {
  const r = Math.SQRT1_2
  const [nx, ny] = { v: [1, 0], h: [0, 1], d: [-r, r], a: [r, r] }[axis.kind]
  const [px, py] = { v: [axis.c, 0], h: [0, axis.c], d: [0, axis.c], a: [axis.c, 0] }[axis.kind]
  const k = across * along - 1
  ctx.translate(px, py)
  ctx.transform(1 + k * nx * nx, k * nx * ny, k * nx * ny, 1 + k * ny * ny, 0, 0)
  ctx.translate(-px, -py)
}

function drawScissors(ctx: CanvasRenderingContext2D, open: number) {
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#1a1416'
  for (const s of [-1, 1]) {
    ctx.save()
    ctx.translate(-12, 0)
    ctx.rotate(s * open)
    ctx.fillStyle = '#e9edf0'
    ctx.beginPath()
    ctx.moveTo(30, 0)
    ctx.lineTo(0, s * 5)
    ctx.lineTo(-10, s * 1)
    ctx.lineTo(0, -s * 1.5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(-20, -s * 5, 11, 6.5, s * 0.25, 0, 7)
    ctx.lineWidth = 7
    ctx.stroke()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#d7263d'
    ctx.stroke()
    ctx.restore()
  }
  ctx.beginPath()
  ctx.arc(-12, 0, 2.2, 0, 7)
  ctx.fillStyle = '#1a1416'
  ctx.fill()
}

function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16)
  const part = (s: number) => Math.round(((v >> s) & 255) * k)
  return `rgb(${part(16)} ${part(8)} ${part(0)})`
}

function makeGrain(ctx: CanvasRenderingContext2D): CanvasPattern {
  const size = 192
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const g = tile.getContext('2d')!
  const image = g.createImageData(size, size)
  for (let i = 0; i < image.data.length; i += 4) {
    const light = Math.random() < 0.5 ? 0 : 255
    image.data[i] = image.data[i + 1] = image.data[i + 2] = light
    image.data[i + 3] = Math.random() * 13
  }
  g.putImageData(image, 0, 0)
  return ctx.createPattern(tile, 'repeat')!
}
