import { dailySeed } from './generate.ts'

export function streak(solved: (seed: number) => boolean, today: Date): number {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  const back = () => day.setDate(day.getDate() - 1)
  if (!solved(dailySeed(day))) back()
  let days = 0
  for (; solved(dailySeed(day)); back()) days++
  return days
}
