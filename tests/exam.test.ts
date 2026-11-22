import { describe, expect, it } from 'vitest'
import { calculateExamResult, elapsedSeconds } from '../src/lib/exam'

const questions = [
  { id: 1, correctOption: 'a' },
  { id: 2, correctOption: 'b' },
  { id: 'q3', correctOption: 'c' },
]

describe('calculateExamResult', () => {
  it(' calcula aciertos y porcentaje', () => {
    expect(calculateExamResult(questions, { '1': 'a', '2': 'x', q3: 'c' })).toEqual({
      correct: 2,
      total: 3,
      percentage: 67,
    })
  })

  it(' maneja cuestionario vacío y respuestas ausentes', () => {
    expect(calculateExamResult([], {})).toEqual({ correct: 0, total: 0, percentage: 0 })
    expect(calculateExamResult(questions, {})).toEqual({ correct: 0, total: 3, percentage: 0 })
  })
})

describe('elapsedSeconds', () => {
  it(' devuelve cero sin inicio o con fecha inválida', () => {
    expect(elapsedSeconds(null, 1000)).toBe(0)
    expect(elapsedSeconds(new Date('invalid'), 1000)).toBe(0)
  })

  it(' calcula segundos transcurridos sin valores negativos', () => {
    const start = new Date('2026-11-19T10:00:00.000Z')
    expect(elapsedSeconds(start, start.getTime() + 90_000)).toBe(90)
    expect(elapsedSeconds(start, start.getTime() - 90_000)).toBe(0)
  })
})
