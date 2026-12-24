import { triCount, trianglePoints } from './grid.ts'

type Point = [number, number]

export function outline(n: number, region: Uint8Array): Point[][] {
  const w = 2 * n + 1
  const key = (p: Point) => p[1] * w + p[0]
  const edges = new Map<number, Map<number, [Point, Point]>>()
  const remove = (from: number, to: number) => {
    const m = edges.get(from)
    if (!m?.delete(to)) return false
    if (!m.size) edges.delete(from)
    return true
  }
  for (let t = 0; t < triCount(n); t++) {
    if (!region[t]) continue
    const pts = trianglePoints(n, t).map(([x, y]): Point => [2 * x, 2 * y])
    for (let i = 0; i < 3; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % 3]
      if (remove(key(b), key(a))) continue
      if (!edges.has(key(a))) edges.set(key(a), new Map())
      edges.get(key(a))!.set(key(b), [a, b])
    }
  }

  const loops: Point[][] = []
  while (edges.size) {
    const [firstKey, firstEdges] = edges.entries().next().value!
    const start = firstEdges.values().next().value!
    remove(firstKey, key(start[1]))
    const loop: Point[] = [start[0]]
    let [prev, at] = start
    while (key(at) !== firstKey) {
      loop.push(at)
      const options = [...edges.get(key(at))!.values()]
      const heading = Math.atan2(at[1] - prev[1], at[0] - prev[0])
      const turn = ([a, b]: [Point, Point]) => {
        const d = Math.atan2(b[1] - a[1], b[0] - a[0]) - heading
        return Math.atan2(Math.sin(d), Math.cos(d))
      }
      const next = options.reduce((best, e) => (turn(e) > turn(best) ? e : best))
      remove(key(at), key(next[1]))
      prev = at
      at = next[1]
    }
    loops.push(simplify(loop))
  }
  return loops.map((loop) => loop.map(([x, y]): Point => [x / 2, y / 2]))
}

function simplify(loop: Point[]): Point[] {
  return loop.filter((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length]
    const b = loop[(i + 1) % loop.length]
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0])
  })
}

export function pathData(n: number, region: Uint8Array): string {
  return outline(n, region)
    .map((loop) => `M${loop.map(([x, y]) => `${x} ${y}`).join('L')}Z`)
    .join('')
}
