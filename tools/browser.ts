import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function connect(url: string, onEvent: (message: any) => void = () => {}) {
  const socket = new WebSocket(url)
  await new Promise((r) => socket.addEventListener('open', r, { once: true }))
  let id = 0
  const pending = new Map<number, (value: any) => void>()
  socket.addEventListener('message', ({ data }) => {
    const m = JSON.parse(String(data))
    if (!m.id) return onEvent(m)
    pending.get(m.id)?.(m.result ?? m)
    pending.delete(m.id)
  })
  return {
    send: (method: string, params = {}) =>
      new Promise<any>((resolve, reject) => {
        const n = ++id
        const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 10000)
        pending.set(n, (value) => {
          clearTimeout(timer)
          resolve(value)
        })
        socket.send(JSON.stringify({ id: n, method, params }))
      }),
    close: () => socket.close(),
  }
}

export async function openBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'ciach-'))
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--mute-audio',
    '--hide-scrollbars',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-background-timer-throttling',
    '--lang=pl',
    'about:blank',
  ])
  const endpoint = await new Promise<string>((resolve, reject) => {
    chrome.on('error', reject)
    chrome.stderr.on('data', (d) => {
      const found = /ws:\/\/[^\s]+/.exec(String(d))
      if (found) resolve(found[0])
    })
  })
  const { host } = new URL(endpoint)
  const root = await connect(endpoint)

  async function page(width: number, height: number, options: { calm?: boolean; scale?: number; touch?: boolean } = {}) {
    const { browserContextId } = await root.send('Target.createBrowserContext')
    const { targetId } = await root.send('Target.createTarget', { url: 'about:blank', browserContextId })
    const errors: string[] = []
    const { send, close } = await connect(`ws://${host}/devtools/page/${targetId}`, (m) => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description)
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(JSON.stringify(m.params.args))
    })
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: options.scale ?? 1, mobile: !!options.touch })
    if (options.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    if (options.calm)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    const run = async <T>(expression: string): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    }
    const mouse = (type: string, x: number, y: number, buttons = 0) =>
      send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 })
    const touch = (type: string, points: { x: number; y: number }[]) =>
      send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const until = async (expression: string, limit = 6000) => {
      const end = Date.now() + limit
      while (!(await run<boolean>(expression))) {
        if (Date.now() > end) throw new Error(`Timed out: ${expression}`)
        await wait(15)
      }
    }
    const KEYS: Record<string, number> = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }
    const key = async (name: string) => {
      const code = KEYS[name] ?? name.toUpperCase().charCodeAt(0)
      const text = name === 'Enter' ? '\r' : name.length === 1 ? name : undefined
      const event = { key: name, code: name.length === 1 ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: code }
      await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...event })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
    }
    return {
      errors,
      key,
      run,
      until,
      mouse,
      touch,
      async go(url: string) {
        await send('Page.navigate', { url })
        await until(`document.readyState === 'complete' && !!window.table`)
        await run('document.fonts.ready.then(() => 1)')
      },
      async click(x: number, y: number) {
        await mouse('mouseMoved', x, y)
        await mouse('mousePressed', x, y, 1)
        await mouse('mouseReleased', x, y)
      },
      async shot(file: string) {
        const type = file.split('.').pop()
        const format = type === 'png' ? { format: 'png' } : { format: type === 'jpg' ? 'jpeg' : type, quality: 86 }
        const { data } = await send('Page.captureScreenshot', format)
        writeFileSync(file, Buffer.from(data, 'base64'))
      },
      close,
    }
  }

  return {
    page,
    async close() {
      root.close()
      const gone = new Promise((r) => chrome.once('exit', r))
      chrome.kill()
      await gone
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}

export type Page = Awaited<ReturnType<Awaited<ReturnType<typeof openBrowser>>['page']>>

export const settled = (p: Page) => p.until('table.idle && table.view.frame === 0')

export async function foldAll(p: Page, folds: { kind: string; c: number }[]) {
  for (const f of folds) {
    await settled(p)
    const spot = await p.run<{ x: number; y: number }>(
      `(() => { const b = table.buttons.find((b) => b.axis.kind === '${f.kind}' && b.axis.c === ${f.c}).el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`,
    )
    const layers = await p.run<number>('table.paper.folds.length')
    await p.click(spot.x, spot.y)
    await p.until(`table.paper.folds.length === ${layers + 1} && table.idle`)
  }
}

export async function screenPath(p: Page, path: readonly (readonly number[])[]) {
  await settled(p)
  return p.run<[number, number][]>(`${JSON.stringify(path)}.map(([x, y]) => table.view.toScreen(x, y))`)
}

export async function drag(p: Page, points: [number, number][], release = true) {
  await p.mouse('mouseMoved', ...points[0])
  await p.mouse('mousePressed', ...points[0], 1)
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    await p.mouse('mouseMoved', (ax + bx) / 2, (ay + by) / 2, 1)
    await p.mouse('mouseMoved', bx, by, 1)
  }
  if (release) await p.mouse('mouseReleased', ...points[points.length - 1])
}

export async function press(p: Page, act: string) {
  const { x, y } = await p.run<{ x: number; y: number }>(
    `(() => { const b = document.querySelector('[data-act="${act}"]').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })()`,
  )
  await p.click(x, y)
}
