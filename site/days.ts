import { daily } from '../src/core/generate.ts'
import { patternSvg } from '../src/ui/art.ts'

export function showDays(list: HTMLOListElement, lang: string) {
  const weekday = new Intl.DateTimeFormat(lang, { weekday: 'long' })
  const now = new Date()
  for (const [back, item] of [...list.children].entries()) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
    const { target, recipe } = daily(date)
    const art = `<span class="day">${patternSvg(recipe.n, target)}</span>`
    item.innerHTML = back
      ? `${art}<span>${weekday.format(date)}</span>`
      : `<a href="${list.dataset.href}">${art}<span>${list.dataset.today}</span></a>`
  }
}
