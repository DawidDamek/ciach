import { centroid, triCount, trianglePoints } from '../src/core/grid.ts'
import { SIZE, UNIT } from '../src/core/freehand.ts'
import { cookFree } from '../src/core/free-recipes.ts'
import { LEVELS } from '../src/core/levels.ts'
import { createPaper, fold } from '../src/core/paper.ts'
import type { Paper } from '../src/core/paper.ts'
import { loopsToPath, traceMask } from '../src/core/trace.ts'
import { logoSvg, patternSvg } from '../src/ui/art.ts'
import { FOLDS, PRESETS } from './cuts.ts'
import { type SiteLang, texts } from './text.ts'

const ORIGIN = 'https://dawid-damek.netlify.app/ciach/'
const LOGO = ['#c8202e', '#1b4fa0', '#c8202e', '#1c614a', '#c8202e']

const ornament = loopsToPath(
  traceMask(cookFree({ id: 'ornament', pl: '', en: '', folds: FOLDS, cuts: PRESETS[0] }), SIZE, UNIT).map((loop) =>
    loop.map(([x, y]): [number, number] => [+x.toFixed(2), +y.toFixed(2)]),
  ),
)

const cutout = '<svg viewBox="0 0 8 8"><use href="#cutout"/></svg>'
const lace = (name: string, count: number) => `<div class="lace ${name}" aria-hidden="true">${cutout.repeat(count)}</div>`

function triangles(): string {
  const n = 8
  const folded = FOLDS.reduce<Paper>(fold, createPaper(n))
  const lit = folded.pos.reduce((best, p) => {
    const distance = (t: number) => Math.hypot(...centroid(n, t).map((v, i) => v / 6 - [3.4, 1.6][i]))
    return distance(p) < distance(best) ? p : best
  }, folded.pos[0])
  const shapes = Array.from({ length: triCount(n) }, (_, t) => {
    const p = folded.pos[t]
    return `<path data-p="${p}"${p === lit ? ' class="lit"' : ''} d="M${trianglePoints(n, t).map((v) => v.join(' ')).join('L')}Z"/>`
  })
  return `<svg class="grid-demo" preserveAspectRatio="xMinYMin meet" viewBox="-.05 -.05 8.1 8.1" aria-hidden="true">${shapes.join('')}<path class="crease" d="M4 0V8M0 4H8M0 0L8 8"/></svg>`
}

export function head(lang: SiteLang): string {
  const s = texts[lang]
  const url = ORIGIN + (lang === 'pl' ? 'pl/' : '')
  return `<title>${s.title}</title>
    <meta name="description" content="${s.description}" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="en" href="${ORIGIN}" />
    <link rel="alternate" hreflang="pl" href="${ORIGIN}pl/" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${s.title}" />
    <meta property="og:description" content="${s.description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${ORIGIN}site/og-${lang}.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="${lang === 'pl' ? 'pl_PL' : 'en_GB'}" />
    <meta name="twitter:card" content="summary_large_image" />`
}

export function body(lang: SiteLang): string {
  const s = texts[lang]
  const up = lang === 'pl' ? '../' : './'
  const game = (hash = '') => `${up}play/?lang=${lang}#/${hash}`
  const play = `<a class="button" href="${game()}">${s.play}</a>`

  const wall = LEVELS.map(
    (l) =>
      `<li style="--table:${l.chapter.palette.table};--paper:${l.chapter.palette.paper}"><a href="${game(l.id)}" aria-label="${l.name[lang]}">${patternSvg(l.recipe.n, l.target)}</a></li>`,
  ).join('')

  const html = `
    <svg class="defs" aria-hidden="true"><symbol id="cutout" viewBox="0 0 8 8"><path id="cutout-path" d="${ornament}"/></symbol></svg>
    <header class="hero" id="top">
      <canvas id="sheet" aria-label="${s.sheet}" role="img"></canvas>
      <nav class="bar">
        <a href="${lang === 'pl' ? '/pl/' : '/'}">${s.home}</a>
        <a href="${lang === 'pl' ? '../' : './pl/'}" lang="${lang === 'pl' ? 'en' : 'pl'}" hreflang="${lang === 'pl' ? 'en' : 'pl'}">${s.other}</a>
      </nav>
      <div class="intro">
        <h1>${logoSvg(LOGO)}</h1>
        <p class="lead">${s.lead}</p>
        ${play}
      </div>
      <div class="dock" hidden>
        <p id="note" role="status">${s.ready}</p>
        <div class="tools">
          <button type="button" class="soft" id="auto">${s.cutForMe}</button>
          <button type="button" class="button" id="unfold" disabled>${s.unfold}</button>
        </div>
      </div>
    </header>
    <main>
      ${lace('first', 8)}
      <section class="wall">
        <div class="wall-text"><h2>${s.wallTitle}</h2><p>${s.wallText}</p></div>
        <ul>${wall}</ul>
      </section>
      <section class="hand">
        <div class="hand-text">
          <h2>${s.handTitle}</h2>
          <p>${s.handText}</p>
          <ul>${s.challenges.map(([id, name, rule]) => `<li><a href="${game(id)}">${name}</a>, ${rule}</li>`).join('')}</ul>
        </div>
        <a class="shot" href="${game('memory')}">
          <picture>
            <source media="(max-width: 700px)" srcset="/site/memory-${lang}-phone.webp" width="780" height="1000" />
            <img src="/site/memory-${lang}.webp" width="1800" height="1125" loading="lazy" decoding="async" alt="${s.shotAlt}" />
          </picture>
        </a>
      </section>
      ${lace('second', 16)}
      <section class="daily">
        <div class="daily-text"><h2>${s.dailyTitle}</h2><p>${s.dailyText}</p></div>
        <ol id="days" data-today="${s.today}" data-href="${game('daily')}">${'<li><span class="day"></span></li>'.repeat(7)}</ol>
      </section>
      <section class="how">
        <h2>${s.howTitle}</h2>
        <figure>${triangles()}<figcaption>${s.gridCaption}</figcaption></figure>
        <dl>${s.notes.map(([name, text]) => `<div><dt>${name}</dt><dd>${text}</dd></div>`).join('')}</dl>
      </section>
    </main>
    <footer class="end">
      <div class="end-art" aria-hidden="true">${cutout}</div>
      <div class="end-text">
        <p class="lead" id="credit">${s.endDefault}</p>
        <div class="tools">${play}<a class="soft" href="#top">${s.toTop}</a></div>
        <p class="sign">Ciach, 2026. <a href="${lang === 'pl' ? '/pl/' : '/'}">${s.home}</a></p>
      </div>
    </footer>`
  return lang === 'pl' ? html.replace(/(?<=[\s>(„])([aiouwzAIOUWZ]) (?=[^<]*<)/g, '$1\u00a0') : html
}
