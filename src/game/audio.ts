import { store } from '../ui/store.ts'

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function ready(): AudioContext | null {
  if (!store.sound) return null
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return ctx
}

function hiss(at: number, length: number, from: number, to: number, level: number, q = 0.8) {
  const c = ctx!
  const source = c.createBufferSource()
  const filter = c.createBiquadFilter()
  const gain = c.createGain()
  source.buffer = noise
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + length * 0.15)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  source.connect(filter).connect(gain).connect(c.destination)
  source.start(at, Math.random() * 0.4, length + 0.05)
}

function pluck(at: number, frequency: number, level: number) {
  const c = ctx!
  for (const [ratio, share] of [[1, 1], [2, 0.35], [3, 0.12]]) {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'triangle'
    osc.frequency.value = frequency * ratio
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level * share, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7 / ratio)
    osc.connect(gain).connect(c.destination)
    osc.start(at)
    osc.stop(at + 0.8)
  }
}

export const sound = {
  tick() {
    const c = ready()
    if (c) hiss(c.currentTime, 0.035, 5200, 3400, 0.09, 2)
  },
  snip() {
    const c = ready()
    if (!c) return
    hiss(c.currentTime, 0.07, 2600, 6500, 0.3, 1.4)
    hiss(c.currentTime + 0.07, 0.05, 7000, 3800, 0.4, 2)
  },
  fold() {
    const c = ready()
    if (c) hiss(c.currentTime, 0.32, 700, 2600, 0.16)
  },
  unfold() {
    const c = ready()
    if (c) hiss(c.currentTime, 0.36, 2800, 900, 0.18)
  },
  refuse() {
    const c = ready()
    if (c) hiss(c.currentTime, 0.12, 420, 260, 0.3)
  },
  win() {
    const c = ready()
    if (!c) return
    const lydian = [0, 4, 6, 7, 11, 12]
    lydian.forEach((step, i) =>
      pluck(c.currentTime + [0, 0.11, 0.22, 0.44, 0.55, 0.66][i], 392 * 2 ** (step / 12), 0.13),
    )
  },
}
