import type { Axis } from './grid.ts'
import { type CutError, type Paper, createPaper } from './paper.ts'

export const CELLS = 8
export const UNIT = 96
export const SIZE = CELLS * UNIT

export type Point = [number, number]
export type FreeCut = { ok: true; paper: Paper; piece: Uint8Array } | { ok: false; error: CutError }

export const freePaper = (): Paper => createPaper(CELLS, undefined, new Uint8Array(SIZE * SIZE).fill(1))

interface Layer {
  origin: number
  dx: number
  dy: number
  z: number
  flipped: boolean
  movedLast: boolean
}

function reflectPixel({ kind, c }: Axis, [x, y]: Point): Point {
  const at = c * UNIT
  if (kind === 'v') return [2 * at - 1 - x, y]
  if (kind === 'h') return [x, 2 * at - 1 - y]
  if (kind === 'd') return [y - at, x + at]
  return [at - 1 - y, at - 1 - x]
}

function pixelSide({ kind, c }: Axis, x: number, y: number): number {
  const at = c * UNIT
  if (kind === 'v') return x + 0.5 - at
  if (kind === 'h') return y + 0.5 - at
  if (kind === 'd') return y - x - at
  return x + y + 1 - at
}

function layersOf(folds: readonly Axis[]): Layer[] {
  const layers: Layer[] = []
  for (let bits = 0; bits < 2 ** folds.length; bits++) {
    const source = (p: Point): number => {
      for (let i = folds.length - 1; i >= 0; i--) if (bits & (1 << i)) p = reflectPixel(folds[i], p)
      return p[1] * SIZE + p[0]
    }
    let z = 0
    let flipped = false
    for (let i = 0; i < folds.length; i++) {
      if (!(bits & (1 << i))) continue
      z = 2 ** (i + 1) - 1 - z
      flipped = !flipped
    }
    const origin = source([0, 0])
    layers.push({
      origin,
      dx: source([1, 0]) - origin,
      dy: source([0, 1]) - origin,
      z,
      flipped,
      movedLast: bits >> (folds.length - 1) === 1,
    })
  }
  return layers.sort((a, b) => b.z - a.z)
}

export type Part = { axis: Axis; moving: boolean } | 'flap' | 'all'

export function layersSeen(paper: Paper, part: Part = 'all'): { front: Uint8Array; back: Uint8Array } {
  const { folds } = paper
  const mask = paper.mask!
  const layers = layersOf(folds).filter((l) => part !== 'flap' || l.movedLast)
  const front = new Uint8Array(SIZE * SIZE)
  const back = new Uint8Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (folds.some((f) => pixelSide(f, x, y) > 0)) continue
      if (typeof part === 'object' && pixelSide(part.axis, x, y) > 0 !== part.moving) continue
      for (const l of layers) {
        if (!mask[l.origin + l.dx * x + l.dy * y]) continue
        ;(l.flipped ? back : front)[y * SIZE + x] = 1
        break
      }
    }
  }
  return { front, back }
}

export function freeSilhouette(paper: Paper): Uint8Array {
  const { front, back } = layersSeen(paper)
  for (let i = 0; i < front.length; i++) front[i] |= back[i]
  return front
}

export const insideMask = (region: Uint8Array, [x, y]: Point): boolean => {
  const px = Math.floor(x * UNIT)
  const py = Math.floor(y * UNIT)
  return px >= 0 && py >= 0 && px < SIZE && py < SIZE && region[py * SIZE + px] === 1
}

export function nearestOutside(region: Uint8Array, [x, y]: Point, reach: number): Point | null {
  for (let r = 0; r <= reach; r += 1.5 / UNIT) {
    for (let k = 0; k < 24; k++) {
      const p: Point = [x + Math.cos((k * Math.PI) / 12) * r, y + Math.sin((k * Math.PI) / 12) * r]
      if (!insideMask(region, p)) {
        const extra = (r + 3 / UNIT) / (r || 1)
        return r ? [x + (p[0] - x) * extra, y + (p[1] - y) * extra] : p
      }
    }
  }
  return null
}

function pixelsAlong(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (let i = 1; i < points.length; i++) {
    let [x, y] = points[i - 1].map((v) => Math.floor(v * UNIT))
    const [ex, ey] = points[i].map((v) => Math.floor(v * UNIT))
    const dx = Math.abs(ex - x)
    const dy = -Math.abs(ey - y)
    const sx = x < ex ? 1 : -1
    const sy = y < ey ? 1 : -1
    let error = dx + dy
    for (;;) {
      out.push([x, y])
      if (x === ex && y === ey) break
      const twice = 2 * error
      if (twice >= dy) {
        error += dy
        x += sx
      }
      if (twice <= dx) {
        error += dx
        y += sy
      }
    }
  }
  return out
}

function label(region: Uint8Array, wall?: Uint8Array): { labels: Uint16Array; sizes: number[] } {
  const labels = new Uint16Array(SIZE * SIZE)
  const stack = new Int32Array(SIZE * SIZE)
  const sizes = [0]
  for (let start = 0; start < region.length; start++) {
    if (!region[start] || labels[start] || wall?.[start]) continue
    const id = sizes.length
    let top = 0
    let size = 0
    stack[top++] = start
    labels[start] = id
    while (top) {
      const i = stack[--top]
      size++
      const x = i % SIZE
      const visit = (j: number) => {
        if (region[j] && !labels[j] && !wall?.[j]) {
          labels[j] = id
          stack[top++] = j
        }
      }
      if (x > 0) visit(i - 1)
      if (x < SIZE - 1) visit(i + 1)
      if (i >= SIZE) visit(i - SIZE)
      if (i < SIZE * (SIZE - 1)) visit(i + SIZE)
    }
    sizes.push(size)
  }
  return { labels, sizes }
}

const largest = (sizes: number[]) => sizes.indexOf(Math.max(...sizes))

export function freePiece(region: Uint8Array, points: readonly Point[]): Uint8Array | null {
  const isIn = ([x, y]: Point) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && region[y * SIZE + x] === 1
  const line = pixelsAlong(points)
  const lastOut = line.findLastIndex((p) => !isIn(p))
  const cutLine = line.slice(0, lastOut + 1).filter(isIn)
  if (!line.length || isIn(line[0]) || !cutLine.length) return null
  const wall = new Uint8Array(SIZE * SIZE)
  for (const [x, y] of cutLine) wall[y * SIZE + x] = 1
  const { labels, sizes } = label(region, wall)
  if (sizes.length < 3) return null
  const keep = largest(sizes)
  const piece = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < piece.length; i++) if (labels[i] && labels[i] !== keep) piece[i] = 1
  for (const [x, y] of cutLine) {
    let kept = false
    let falling = false
    for (let j = Math.max(0, y - 1); j <= Math.min(SIZE - 1, y + 1); j++) {
      for (let i = Math.max(0, x - 1); i <= Math.min(SIZE - 1, x + 1); i++) {
        const id = labels[j * SIZE + i]
        if (id === keep) kept = true
        else if (id) falling = true
      }
    }
    if (falling && !kept) piece[y * SIZE + x] = 1
  }
  return piece
}

export function freeCut(paper: Paper, points: readonly Point[]): FreeCut {
  const piece = freePiece(freeSilhouette(paper), points)
  if (!piece) return { ok: false, error: 'open' }
  const mask = paper.mask!.slice()
  for (const l of layersOf(paper.folds))
    for (let y = 0, i = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++, i++) if (piece[i]) mask[l.origin + l.dx * x + l.dy * y] = 0
  const { labels, sizes } = label(mask)
  const keep = largest(sizes)
  const crumbs = sizes.reduce((sum, s, i) => (i === keep ? sum : sum + s), 0)
  if (crumbs > SIZE * SIZE * 0.004) return { ok: false, error: 'apart' }
  for (let i = 0; i < mask.length; i++) if (labels[i] !== keep) mask[i] = 0
  return { ok: true, paper: { ...paper, mask }, piece }
}

export interface Score {
  percent: number
  missing: Uint8Array
}

export function score(mask: Uint8Array, target: Uint8Array): Score {
  const missing = new Uint8Array(mask.length)
  let both = 0
  let either = 0
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] && !target[i]) both++
    if (!mask[i] || !target[i]) either++
    if (!mask[i] && target[i]) missing[i] = 1
  }
  return { percent: either ? Math.floor((100 * both) / either) : 100, missing }
}
