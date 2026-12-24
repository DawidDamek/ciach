import type { Palette } from '../core/levels.ts'
import { paletteStyle, toggles } from './home.ts'
import { t } from './i18n.ts'

type Tool = 'undo' | 'reset' | 'hint'

export interface HudAction {
  label: string
  href?: string
  act?: string
}

export interface HudOptions {
  title: string
  palette: Palette
  target?: string
  caption?: string
  tools?: Tool[]
  unfold?: string | null
  locked?: boolean
  studio?: { swatches: string[]; colour: number; fine: boolean }
}

export class Hud {
  private root: HTMLElement

  constructor(root: HTMLElement) {
    this.root = root
  }

  render({ title, palette, target, studio, caption = t().target, tools = ['undo', 'reset'], unfold = t().unfold, locked = false }: HudOptions) {
    const s = t()
    document.getElementById('game')!.setAttribute('style', paletteStyle(palette))
    this.root.innerHTML = `
      <header class="bar">
        <a class="quiet" href="#/">${s.back}</a>
        <h1>${title}</h1>
        ${toggles(!locked)}
      </header>
      ${target ? `<figure class="card"><div class="card-art">${target}</div><figcaption>${caption}<span class="counter"></span></figcaption></figure>` : ''}
      ${studio ? this.studioPanel(studio) : ''}
      <div class="dock">
        <div class="verdict">
          <p class="score" role="status" hidden></p>
          <p class="note" role="status"></p>
        </div>
        <div class="tools">
          ${tools.map((tool) => `<button type="button" class="soft" data-act="${tool}">${s[tool]}</button>`).join('')}
          ${unfold ? `<button type="button" class="button" data-act="unfold">${unfold}</button>` : ''}
        </div>
      </div>`
  }

  private studioPanel({ swatches, colour, fine }: NonNullable<HudOptions['studio']>): string {
    const s = t()
    const paints = swatches
      .map(
        (hex, i) =>
          `<button type="button" class="swatch" data-act="colour" data-value="${i}" aria-pressed="${i === colour}" aria-label="${s.colours[i]}" style="--swatch:${hex}"></button>`,
      )
      .join('')
    const grid = [s.gridCoarse, s.gridFine]
      .map(
        (name, i) =>
          `<button type="button" class="soft" data-act="grid" data-value="${i}" aria-pressed="${fine === (i === 1)}">${name}</button>`,
      )
      .join('')
    return `<aside class="studio">
      <div role="group" aria-label="${s.paperColour}" class="swatches">${paints}</div>
      <div role="group" aria-label="${s.grid}" class="pair"><span>${s.grid}</span>${grid}</div>
      <div class="saves">
        <button type="button" class="soft" data-act="share">${s.share}</button>
        <button type="button" class="soft" data-act="svg">${s.downloadSvg}</button>
        <button type="button" class="soft" data-act="png">${s.downloadPng}</button>
      </div>
    </aside>`
  }

  note(text: string) {
    const el = this.root.querySelector<HTMLElement>('.note')
    if (el && el.textContent !== text) el.textContent = text
  }

  counter(text: string) {
    const el = this.root.querySelector('.counter')
    if (el) el.textContent = text
  }

  enable(act: string, on: boolean) {
    const el = this.root.querySelector<HTMLButtonElement>(`[data-act="${act}"]`)
    if (!el) return
    if (!on && el === document.activeElement) document.getElementById('canvas')!.focus({ preventScroll: true })
    el.disabled = !on
  }

  score(text: string) {
    const el = this.root.querySelector<HTMLElement>('.score')
    if (!el) return
    el.hidden = !text
    el.textContent = text
  }

  showTarget(svg: string) {
    const art = this.root.querySelector('.card-art')
    if (art) art.innerHTML = svg
  }

  clear(on: boolean) {
    for (const el of this.root.querySelectorAll('.tools, .card')) el.classList.toggle('away', on)
  }

  offer(link: { href: string; label: string } | null) {
    this.root.querySelector('.offer')?.remove()
    const unfold = this.root.querySelector<HTMLElement>('[data-act="unfold"]')
    if (!unfold) return
    unfold.hidden = !!link
    if (link) unfold.insertAdjacentHTML('afterend', `<a class="button offer" href="${link.href}">${link.label}</a>`)
  }

  win(title: string, detail: string, actions: HudAction[]) {
    const dock = this.root.querySelector<HTMLElement>('.dock')!
    dock.classList.add('won')
    this.root.querySelector('.card')?.classList.add('done')
    dock.innerHTML = `
      <div role="status"><p class="won-title">${title}</p><p>${detail}</p></div>
      <div class="tools">
        ${actions
          .map(({ label, href, act }, i) => {
            const look = i === actions.length - 1 ? 'button' : 'soft'
            return href ? `<a class="${look}" href="${href}">${label}</a>` : `<button type="button" class="${look}" data-act="${act}">${label}</button>`
          })
          .join('')}
      </div>`
    dock.querySelector<HTMLElement>('.button')!.focus({ preventScroll: true })
  }
}
