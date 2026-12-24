import type { Point } from '../src/core/freehand.ts'
import type { Axis } from '../src/core/grid.ts'

export const FOLDS: Axis[] = [
  { kind: 'v', c: 4 },
  { kind: 'h', c: 4 },
  { kind: 'd', c: 0 },
]

const ray = (slant: number, r: number): Point => {
  const angle = (slant * Math.PI) / 4
  return [4 - r * Math.sin(angle), 4 - r * Math.cos(angle)]
}

const arc = (r: (slant: number) => number): Point[] =>
  Array.from({ length: 41 }, (_, i) => -0.05 + (1.1 * i) / 40).map((s) => ray(s, r(s)))

const petal = (side: 0 | 1, from: number, to: number, width: number, lean = 0.5): Point[] => {
  const out = side ? 1.08 : -0.08
  const inner = Array.from({ length: 25 }, (_, i): Point => {
    const s = i / 24
    const bulge = width * Math.sin(Math.PI * s ** (Math.log(0.5) / Math.log(lean)))
    const r = from + (to - from) * s
    return ray(side ? 1 - bulge / r : bulge / r, r)
  })
  return [ray(out, from), ...inner, ray(out, to)]
}

const corners = (...points: [number, number][]) => points.map(([s, r]) => ray(s, r))

const wave = (s: number, turns: number) => Math.abs(Math.cos(s * turns * Math.PI))

export const PRESETS: Point[][][] = [
  [
    arc((s) => 3 + 0.95 * wave(s, 1) ** 0.8),
    petal(0, 1.5, 3.4, 0.62, 0.65),
    petal(1, 1.6, 3.2, 0.5, 0.6),
    arc((s) => 0.95 - 0.35 * (1 - wave(s, 1))),
  ],
  [
    corners([-0.05, 3.95], [0.22, 3.1], [0.5, 3.75], [0.78, 3.1], [1.05, 4.1]),
    corners([-0.08, 2.1], [0.36, 2.55], [-0.08, 3.3]),
    corners([1.08, 2.2], [0.62, 2.75], [1.08, 3.55]),
    corners([1.08, 1.05], [0.45, 1.45], [1.08, 1.85]),
    corners([-0.08, 0.5], [0.5, 0.85], [1.08, 0.5]),
  ],
  [
    arc((s) => 3.55 + 0.35 * wave(s, 3)),
    petal(1, 1.1, 3.3, 0.72, 0.7),
    petal(0, 1.9, 3.2, 0.42, 0.55),
    petal(0, 0.7, 1.5, 0.3, 0.6),
  ],
]
