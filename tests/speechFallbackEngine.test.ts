import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSpeechSynth, makeWebViewUtterance, type SpeechEngine } from '../src/lib/speechFallback'

const audioInstances: MockAudio[] = []

class MockAudio {
  preload = ''
  style = { display: '' }
  parentNode: { removeChild: ReturnType<typeof vi.fn> } | null = null
  src = ''
  currentTime = 0
  playbackRate = 1
  paused = false
  onerror: (() => void) | null = null
  onended: (() => void) | null = null
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn(() => {
    this.paused = true
  })
  removeAttribute = vi.fn()
  load = vi.fn()

  constructor() {
    audioInstances.push(this)
  }
}

const body = {
  appendChild: vi.fn((node: MockAudio) => {
    node.parentNode = body
  }),
  removeChild: vi.fn((node: MockAudio) => {
    node.parentNode = null
  }),
}

function stubBrowser() {
  vi.stubGlobal('window', {
    setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
    clearTimeout: (id: number) => clearTimeout(id),
  })
  vi.stubGlobal('document', { body })
  vi.stubGlobal('Audio', MockAudio)
}

function getEngine(): SpeechEngine {
  const engine = getSpeechSynth()
  if (!engine) throw new Error('missing speech engine')
  return engine
}

describe('speechFallback WebView engine', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    audioInstances.length = 0
    stubBrowser()
    getEngine().cancel()
  })

  it(' devuelve null sin window', () => {
    vi.stubGlobal('window', undefined)
    expect(getSpeechSynth()).toBeNull()
  })

  it(' crea y reutiliza el motor fallback', () => {
    const engine = getEngine()
    expect(getSpeechSynth()).toBe(engine)
    expect(engine.getVoices()).toEqual([])
  })

  it(' reproduce texto corto sin crear audio', async () => {
    const engine = getEngine()
    const utterance = makeWebViewUtterance('hi')
    utterance.onstart = vi.fn()
    utterance.onend = vi.fn()

    engine.speak(utterance)

    expect(utterance.onstart).toHaveBeenCalledTimes(1)
    expect(audioInstances.length).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(utterance.onend).toHaveBeenCalledTimes(1)
  })

  it(' cancel evita el evento final de texto corto', async () => {
    const engine = getEngine()
    const utterance = makeWebViewUtterance('hi')
    utterance.onend = vi.fn()

    engine.speak(utterance)
    engine.cancel()
    await new Promise((resolve) => setTimeout(resolve, 120))

    expect(utterance.onend).not.toHaveBeenCalled()
  })

  it(' reproduce fragmentos y finaliza una sola vez', () => {
    const engine = getEngine()
    const text = `${'A'.repeat(100)}. ${'B'.repeat(100)}.`
    const utterance = makeWebViewUtterance(text)
    utterance.onstart = vi.fn()
    utterance.onend = vi.fn()

    engine.speak(utterance)

    expect(audioInstances.length).toBe(1)
    const audio = audioInstances[0]
    const firstSrc = audio.src
    expect(firstSrc).toContain('client=tw-ob')
    expect(utterance.onstart).toHaveBeenCalledTimes(1)

    const firstEnded = audio.onended
    if (!firstEnded) throw new Error('missing onended')
    firstEnded()
    expect(audioInstances.length).toBe(1)
    expect(audio.src).not.toBe(firstSrc)

    const secondEnded = audio.onended
    if (!secondEnded) throw new Error('missing onended')
    secondEnded()
    expect(utterance.onend).toHaveBeenCalledTimes(1)
  })

  it(' reintenta con variante gtx y reporta error agotado', () => {
    const engine = getEngine()
    const utterance = makeWebViewUtterance('Texto de prueba')
    utterance.onerror = vi.fn()
    utterance.onend = vi.fn()

    engine.speak(utterance)
    const audio = audioInstances[0]
    if (!audio.onerror) throw new Error('missing onerror')

    audio.onerror()
    expect(audio.src).toContain('client=gtx')

    audio.onerror()
    expect(utterance.onerror).toHaveBeenCalledTimes(1)
    expect(utterance.onend).not.toHaveBeenCalled()
  })

  it(' pausa y reanuda conservando la posición', () => {
    const engine = getEngine()
    engine.speak(makeWebViewUtterance('Texto de prueba'))
    const audio = audioInstances[0]
    audio.currentTime = 12
    audio.paused = false

    engine.pause()
    expect(audio.pause).toHaveBeenCalledTimes(1)

    engine.resume()
    expect(audio.currentTime).toBe(12)
    expect(audio.play).toHaveBeenCalledTimes(2)
  })

  it(' ignora callbacks de sesiones anteriores', () => {
    const engine = getEngine()
    const first = makeWebViewUtterance('Primer texto')
    const second = makeWebViewUtterance('Segundo texto')
    second.onend = vi.fn()

    engine.speak(first)
    const firstEnded = audioInstances[0].onended
    if (!firstEnded) throw new Error('missing onended')
    engine.speak(second)

    firstEnded()
    expect(second.onend).not.toHaveBeenCalled()
  })

  it(' cancel limpia audio y callbacks', () => {
    const engine = getEngine()
    engine.speak(makeWebViewUtterance('Texto de prueba'))
    const audio = audioInstances[0]

    engine.cancel()

    expect(audio.onerror).toBeNull()
    expect(audio.onended).toBeNull()
    expect(audio.pause).toHaveBeenCalled()
    expect(audio.removeAttribute).toHaveBeenCalledWith('src')
    expect(audio.load).toHaveBeenCalled()
    expect(body.removeChild).toHaveBeenCalled()
    expect(audioInstances.length).toBe(1)
  })
})
