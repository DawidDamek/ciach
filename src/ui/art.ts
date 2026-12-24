import type { Axis } from '../core/grid.ts'
import type { Palette } from '../core/levels.ts'
import { pathData } from '../core/outline.ts'

export function patternSvg(n: number, pattern: Uint8Array, creases: Axis[] = []): string {
  const lines = creases.map((axis) => {
    const { c } = axis
    const [x1, y1, x2, y2] = {
      v: [c, 0, c, n],
      h: [0, c, n, c],
      d: [Math.max(0, -c), Math.max(0, c), Math.min(n, n - c), Math.min(n, n + c)],
      a: [Math.min(n, c), Math.max(0, c - n), Math.max(0, c - n), Math.min(n, c)],
    }[axis.kind]
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`
  })
  return `<svg class="pattern" viewBox="0 0 ${n} ${n}" aria-hidden="true"><path d="${pathData(n, pattern)}"/>${lines.join('')}</svg>`
}

export function freeSvg(path: string, folded?: string): string {
  const wedge = folded
    ? `<clipPath id="wedge"><path d="${folded}"/></clipPath><path clip-path="url(#wedge)" d="${path}"/><path class="wedge" d="${folded}"/>`
    : ''
  return `<svg class="pattern" viewBox="0 0 8 8" aria-hidden="true"><path${folded ? ' class="faded"' : ''} d="${path}"/>${wedge}</svg>`
}

export function exportSvg(n: number, pattern: Uint8Array, palette: Palette, size = 1200): string {
  const pad = n / 8
  const box = n + 2 * pad
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${box} ${box}"><path fill="${palette.table}" d="M${-pad} ${-pad}h${box}v${box}h${-box}z"/><path fill="${palette.paper}" d="${pathData(n, pattern)}"/></svg>`
}

const LETTERS: { w: number; d: string }[] = [
  { w: 4, d: 'M1 0H4V1L3 2H2V4H3L4 5V6H1L0 5V1Z' },
  { w: 2, d: 'M0 0H2V6H0ZM1 2L.5 3L1 4L1.5 3Z' },
  { w: 5, d: 'M1 0H4L5 1V6H3V5.5L2.5 5L2 5.5V6H0V1ZM2.5 1.5L1.5 2.5L2.5 3.5L3.5 2.5Z' },
  { w: 4, d: 'M1 0H4V1L3 2H2V4H3L4 5V6H1L0 5V1Z' },
  { w: 5, d: 'M0 0H2V1.5L2.5 2L3 1.5V0H5V6H3V4.5L2.5 4L2 4.5V6H0ZM1 2.5L.5 3L1 3.5L1.5 3ZM4 2.5L3.5 3L4 3.5L4.5 3Z' },
]

export function logoSvg(colours: string[], label = 'Ciach'): string {
  let x = 0
  const letters = LETTERS.map(({ w, d }, i) => {
    const out = `<g transform="translate(${x} 0)"><path class="letter" fill="${colours[i % colours.length]}" fill-rule="evenodd" d="${d}"/></g>`
    x += w + 0.5
    return out
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" class="logo" viewBox="0 0 ${x - 0.5} 6" role="img" aria-label="${label}">${letters.join('')}</svg>`
}
