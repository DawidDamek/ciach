import type { FreePattern } from '../core/free-patterns.ts'
import { SIZE, UNIT } from '../core/freehand.ts'

const masks = new Map<string, Uint8Array>()

export function freeTarget({ id, path }: FreePattern): Uint8Array {
  const known = masks.get(id)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.scale(UNIT, UNIT)
  ctx.fill(new Path2D(path))
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE)
  const mask = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 127 ? 1 : 0
  masks.set(id, mask)
  return mask
}
