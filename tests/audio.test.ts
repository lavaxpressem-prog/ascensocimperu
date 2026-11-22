import { describe, expect, it } from 'vitest'
import { cleanTextForSpeech } from '../src/lib/audioUtils'
import { buildQuestionSpeechText } from '../src/lib/audioSpeech'
import type { Question } from '../src/lib/supabase'
import {
  buildTtsUrl,
  chunkText,
  clamp,
  makeWebViewUtterance,
  supportsNativeSpeech,
} from '../src/lib/speechFallback'

describe('cleanTextForSpeech', () => {
  it(' elimina marcadores y normaliza texto', () => {
    const input = '[CAP. I] **ART. 1** \u00ADTexto \u00A0 con  espacios'
    expect(cleanTextForSpeech(input)).toBe('Cap. I Artículo 1 Texto con espacios')
  })

  it(' convierte etiquetas entre corchetes y abbreviaturas', () => {
    expect(cleanTextForSpeech('[Resolución] NUM. 5 REF. x')).toBe(
      'Resolución Numeral 5 Referencia x',
    )
  })

  it(' reduce palabras completamente en mayúsculas', () => {
    expect(cleanTextForSpeech('CONSTITUCION POLITICA')).toBe('Constitucion Politica')
  })
})

describe('speechFallback helpers', () => {
  it(' limita valores', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(clamp(-5, 0, 1)).toBe(0)
    expect(clamp(0.5, 0, 1)).toBe(0.5)
  })

  it(' construye URL TTS codificada', () => {
    const url = buildTtsUrl('tw-ob', 'hola mundo', 'es-ES')
    expect(url).toContain('https://translate.google.com/translate_tts?')
    expect(url).toContain('client=tw-ob')
    expect(url).toContain('tl=es-ES')
    expect(url).toContain('q=hola+mundo')
  })

  it(' divide texto en chunks', () => {
    expect(chunkText('', 10)).toEqual([])
    expect(chunkText('Hola', 10)).toEqual(['Hola'])
    expect(chunkText('Uno dos tres.', 10)).toEqual(['Uno dos', 'tres.'])
  })

  it(' crea utterance para WebView', () => {
    expect(makeWebViewUtterance('texto')).toEqual({
      text: 'texto',
      lang: 'es-ES',
      rate: 0.9,
      pitch: 1,
      volume: 1,
      voice: null,
      onstart: null,
      onend: null,
      onerror: null,
    })
  })

  it(' no detecta speech nativo en entorno Node', () => {
    expect(supportsNativeSpeech()).toBe(false)
  })
})

describe('buildQuestionSpeechText', () => {
  const question: Question = {
    id: 1,
    topic: 'Ley',
    text: '[ART. 1] Texto de la pregunta',
    options: [
      { id: 'a', text: 'Alternativa A' },
      { id: 'b', text: 'Alternativa B' },
    ],
    correctOption: 'b',
    respuestaCorrecta: 'Alternativa B',
    indiceCorrecto: 1,
  }

  it('incluye pregunta, alternativas y respuesta correcta real', () => {
    const text = buildQuestionSpeechText(question, true)
    expect(text).toContain('Texto de la pregunta')
    expect(text).toContain('Alternativa A: Alternativa A')
    expect(text).toContain('La respuesta correcta es la alternativa B.')
  })

  it('omite la respuesta cuando no debe leerse', () => {
    const text = buildQuestionSpeechText(question, false)
    expect(text).not.toContain('La respuesta correcta')
  })
})
