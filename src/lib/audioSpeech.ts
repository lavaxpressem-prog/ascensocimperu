import type { Question } from './supabase'
import { cleanTextForSpeech } from './audioUtils'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function buildQuestionSpeechText(question: Question, readAnswers: boolean): string {
  const parts: string[] = [question.text]

  question.options.forEach((option) => {
    parts.push(`Alternativa ${option.id.toUpperCase()}: ${option.text}`)
  })

  if (readAnswers) {
    const correctIndex = question.options.findIndex(
      (option) => option.id === question.correctOption,
    )
    const letter = LETTERS[correctIndex] ?? String(correctIndex)
    const correctText =
      question.options.find((option) => option.id === question.correctOption)?.text ||
      question.respuestaCorrecta
    parts.push(`La respuesta correcta es la alternativa ${letter}.`)
    parts.push(correctText)
  }

  return cleanTextForSpeech(parts.join(' '))
}
