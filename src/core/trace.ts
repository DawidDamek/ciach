export type Loop = [number, number][]

const DX = [1, 0, -1, 0]
const DY = [0, 1, 0, -1]

export function traceMask(mask: Uint8Array, size: number, unit: number): Loop[] {
  const w = size + 1
  const out = new Uint8Array(w * w)
  const vertices: number[] = []
  const add = (v: number, dir: number) => {
    if (!out[v]) vertices.push(v)
    out[v] |= 1 << dir
  }
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      if (!mask[i]) continue
      const v = y * w + x
      if (y === 0 || !mask[i - size]) add(v, 0)
      if (x === size - 1 || !mask[i + 1]) add(v + 1, 1)
      if (y === size - 1 || !mask[i + size]) add(v + w + 1, 2)
      if (x === 0 || !mask[i - 1]) add(v + w, 3)
    }
  }
  const loops: Loop[] = []
  for (const start of vertices) {
    while (out[start]) {
      let dir = Math.log2(out[start] & -out[start])
      let v = start
      const points: Loop = []
      do {
        out[v] &= ~(1 << dir)
        const x = v % w
        const y = Math.floor(v / w)
        points.push([x + DX[dir] / 2, y + DY[dir] / 2])
        v += DX[dir] + DY[dir] * w
        const next = [1, 0, 3].map((turn) => (dir + turn) & 3).find((d) => out[v] & (1 << d))
        if (next === undefined) break
        dir = next
      } while (v !== start)
      if (points.length > 12) loops.push(simplify(smooth(points), 0.3).map(([px, py]) => [px / unit, py / unit]))
    }
  }
  return loops
}

const WEIGHTS = [1, 2, 3, 4, 3, 2, 1]

function smooth(points: Loop): Loop {
  const count = points.length
  return points.map((_, i) => {
    let x = 0
    let y = 0
    for (let k = 0; k < 7; k++) {
      const p = points[(i + k - 3 + count) % count]
      x += p[0] * WEIGHTS[k]
      y += p[1] * WEIGHTS[k]
    }
    return [x / 16, y / 16]
  })
}

function simplify(points: Loop, tolerance: number): Loop {
  const far = points.reduce(
    (best, p, i) => {
      const d = Math.hypot(p[0] - points[0][0], p[1] - points[0][1])
      return d > best.d ? { d, i } : best
    },
    { d: 0, i: 0 },
  ).i
  return [
    ...reduceLine(points.slice(0, far + 1), tolerance).slice(0, -1),
    ...reduceLine([...points.slice(far), points[0]], tolerance).slice(0, -1),
  ]
}

function reduceLine(points: Loop, tolerance: number): Loop {
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = points[a]
    const dx = points[b][0] - ax
    const dy = points[b][1] - ay
    const length = Math.hypot(dx, dy) || 1
    let worst = tolerance
    let at = 0
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((points[i][0] - ax) * dy - (points[i][1] - ay) * dx) / length
      if (d > worst) {
        worst = d
        at = i
      }
    }
    if (at) {
      keep[at] = 1
      stack.push([a, at], [at, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

export const loopsToPath = (loops: Loop[]) =>
  loops.map((l) => `M${l.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L')}Z`).join('')
