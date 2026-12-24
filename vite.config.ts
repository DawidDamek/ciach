import { type Plugin, defineConfig } from 'vite'
import { body, head } from './site/page.ts'

const site: Plugin = {
  name: 'ciach-site',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const lang = html.includes('<html lang="pl">') ? 'pl' : 'en'
      return html.replace('<!--head-->', () => head(lang)).replace('<!--body-->', () => body(lang))
    },
  },
}

export default defineConfig({
  base: './',
  plugins: [site],
  server: { port: 4341, strictPort: true },
  build: { rolldownOptions: { input: ['index.html', 'pl/index.html', 'play/index.html'] } },
})
