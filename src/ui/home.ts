import { FREE_PATTERNS } from '../core/free-patterns.ts'
import { triCount } from '../core/grid.ts'
import { CHAPTERS, DAILY_PALETTE, LEVELS, type Palette } from '../core/levels.ts'
import { freeSvg, logoSvg, patternSvg } from './art.ts'
import { t } from './i18n.ts'
import { type Challenge, store } from './store.ts'

export const paletteStyle = (p: Palette) => `--table:${p.table};--paper:${p.paper};--ink:${p.ink}`

export function toggles(language = true): string {
  const s = t()
  return `<div class="toggles">
    ${language ? `<button type="button" class="quiet" data-act="lang" lang="${store.lang === 'pl' ? 'en' : 'pl'}">${s.language}</button>` : ''}
    <button type="button" class="quiet" data-act="sound" aria-pressed="${store.sound}">${store.sound ? s.soundOn : s.soundOff}</button>
  </div>`
}

export const FREE_PALETTE: Palette = { table: '#9fd3b4', paper: '#c2186b', ink: '#10281c' }
export const CHALLENGE_PALETTE: Palette = { table: '#17131a', paper: '#ffd23f', ink: '#fff8e6' }

const CHALLENGE_ART: [Challenge, string][] = [
  ['memory', freeSvg(FREE_PATTERNS[4].path)],
  ['onecut', patternSvg(LEVELS[0].recipe.n, LEVELS[0].target)],
  ['gauntlet', freeSvg(FREE_PATTERNS[5].path)],
]

function freehandBand(): string {
  const s = t()
  const tiles = FREE_PATTERNS.map((p) => {
    const best = store.free[p.id]
    return `<li><a class="tile${best ? ' done' : ''}" href="#/free-${p.id}">${freeSvg(p.path)}<span>${p[store.lang]}${best ? ` <b>${best}%</b>` : ''}</span></a></li>`
  }).join('')
  return `<section class="band" id="freehand" style="${paletteStyle(FREE_PALETTE)}">
    <div class="band-head"><h2>${s.freehand}</h2><p>${s.freehandLesson}</p></div>
    <ul class="tiles">${tiles}</ul>
  </section>`
}

function challengeBand(): string {
  const s = t()
  const cards = CHALLENGE_ART.map(([id, art]) => {
    const [name, rule] = s.challenges[id]
    const best = store.records[id]
    const record = best ? s.record(id === 'onecut' ? String(best) : `${best}%`) : s.noRecord
    return `<li><a class="challenge ${id}" href="#/${id}">
      <span class="tile${best ? ' done' : ''}">${art}</span>
      <span class="challenge-text"><strong>${name}</strong><span>${rule}</span><b>${record}</b></span>
    </a></li>`
  }).join('')
  return `<section class="band" id="challenges" style="${paletteStyle(CHALLENGE_PALETTE)}">
    <div class="band-head"><h2>${s.challengesTitle}</h2><p>${s.challengesLesson}</p></div>
    <ul class="challenges">${cards}</ul>
  </section>`
}

export function renderHome(
  root: HTMLElement,
  daily: { n: number; target: Uint8Array; key: string; streak: number },
) {
  const s = t()
  const next = LEVELS.find((l) => !(l.id in store.solved)) ?? LEVELS[0]
  const started = LEVELS.some((l) => l.id in store.solved)
  const blank = new Uint8Array(triCount(8)).fill(1)

  const chapters = CHAPTERS.map((chapter) => {
    const [name, lesson] = s.chapters[chapter.id]
    const tiles = chapter.levels
      .map((level) => {
        const done = level.id in store.solved
        const label = `${level.name[store.lang]}${done ? `, ${s.solved}` : ''}`
        return `<li><a class="tile${done ? ' done' : ''}" href="#/${level.id}" aria-label="${label}">${patternSvg(level.recipe.n, level.target)}<span>${level.name[store.lang]}</span></a></li>`
      })
      .join('')
    return `<section class="band" style="${paletteStyle(chapter.palette)}">
      <div class="band-head"><h2>${name}</h2><p>${lesson}</p></div>
      <ul class="tiles">${tiles}</ul>
    </section>`
  }).join('')

  root.innerHTML = `
    <header class="hero" style="${paletteStyle(CHAPTERS[0].palette)}">
      <div class="hero-bar"><a class="quiet" href="${store.lang === 'pl' ? '../pl/' : '../'}">${s.about}</a>${toggles()}</div>
      <h1>${logoSvg(['#c8202e', '#1b4fa0', '#c8202e', '#1c614a', '#c8202e'])}</h1>
      <div class="hero-foot">
        <p class="tagline">${s.tagline}</p>
        <a class="button" href="#/${next.id}">${started ? s.resume : s.play}</a>
      </div>
    </header>
    <main>
      <div class="extras">
        <a class="extra" href="#/daily" style="${paletteStyle(DAILY_PALETTE)}">
          <span class="tile${daily.key in store.solved ? ' done' : ''}">${patternSvg(daily.n, daily.target)}</span>
          <span class="extra-name">${s.daily}${daily.streak ? `<small>${s.streak(daily.streak)}</small>` : ''}</span>
        </a>
        <button type="button" class="extra" data-act="jump" data-value="freehand" style="${paletteStyle(FREE_PALETTE)}">
          <span class="tile done">${freeSvg(FREE_PATTERNS[0].path)}</span>
          <span class="extra-name">${s.freehand}</span>
        </button>
        <button type="button" class="extra" data-act="jump" data-value="challenges" style="${paletteStyle(CHALLENGE_PALETTE)}">
          <span class="tile done">${CHALLENGE_ART[0][1]}</span>
          <span class="extra-name">${s.challengesTitle}</span>
        </button>
        <a class="extra" href="#/studio" style="${paletteStyle({ table: '#fff', paper: '#1c614a', ink: '#15291f' })}">
          <span class="tile done">${patternSvg(8, blank)}</span>
          <span class="extra-name">${s.studio}</span>
        </a>
      </div>
      ${chapters}
      ${freehandBand()}
      ${challengeBand()}
    </main>`
}
