import { components, triCount } from './grid.ts'

export function encodePattern(n: number, pattern: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(pattern.length / 8))
  pattern.forEach((v, i) => v && (bytes[i >> 3] |= 1 << (i & 7)))
  const text = btoa(String.fromCharCode(...bytes))
  return `${n}.${text.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`
}

export function decodePattern(code: string): { n: number; pattern: Uint8Array } | null {
  const [size, text] = code.split('.')
  const n = Number(size)
  if ((n !== 8 && n !== 16) || !text) return null
  try {
    const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
    if (raw.length !== triCount(n) / 8) return null
    const pattern = Uint8Array.from({ length: triCount(n) }, (_, i) => (raw.charCodeAt(i >> 3) >> (i & 7)) & 1)
    return components(n, pattern).length === 1 ? { n, pattern } : null
  } catch {
    return null
  }
}
