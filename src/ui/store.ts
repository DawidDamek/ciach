export type Lang = 'pl' | 'en'
export type Challenge = 'memory' | 'onecut' | 'gauntlet'

interface Saved {
  solved: Record<string, number>
  lang: Lang
  sound: boolean
  free: Record<string, number>
  records: Partial<Record<Challenge, number>>
}

const KEY = 'ciach'

function load(): Saved {
  const fallback: Saved = {
    solved: {},
    lang: navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en',
    sound: true,
    free: {},
    records: {},
  }
  try {
    const { freeBest, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const store: Saved = { ...fallback, ...saved }
    if (freeBest) store.free.camomile ??= freeBest
    return store
  } catch {
    return fallback
  }
}

export const store = load()

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    return
  }
}

export function recordSolve(id: string, cuts: number) {
  store.solved[id] = Math.min(cuts, store.solved[id] ?? Infinity)
  save()
}

function beat<K extends string>(table: Partial<Record<K, number>>, key: K, value: number): boolean {
  if (value <= (table[key] ?? 0)) return false
  table[key] = value
  save()
  return true
}

export const recordFree = (id: string, percent: number) => beat(store.free, id, percent)
export const recordChallenge = (id: Challenge, value: number) => beat(store.records, id, value)
