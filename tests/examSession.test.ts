import { describe, expect, it } from 'vitest'
import {
  filterQuestionsForReview,
  mergeWrongQuestionIds,
  parseWrongQuestionIds,
  readWrongQuestionIds,
  saveWrongQuestionIds,
} from '../src/lib/examSession'
import type { Question } from '../src/lib/supabase'

const questions: Question[] = [
  {
    id: 1,
    topic: 'Ley',
    text: 'Pregunta 1',
    options: [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ],
    correctOption: 'a',
    respuestaCorrecta: 'A',
    indiceCorrecto: 0,
  },
  {
    id: 2,
    topic: 'Ley',
    text: 'Pregunta 2',
    options: [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ],
    correctOption: 'b',
    respuestaCorrecta: 'B',
    indiceCorrecto: 1,
  },
]

describe('examSession helpers', () => {
  it('parsea IDs válidos y descarta datos corruptos', () => {
    expect(parseWrongQuestionIds('[1,"2",3,3,-4,null,"x"]')).toEqual([1, 2, 3])
    expect(parseWrongQuestionIds('no-json')).toEqual([])
    expect(parseWrongQuestionIds(null)).toEqual([])
  })

  it('fusiona IDs sin duplicados y con límite', () => {
    expect(mergeWrongQuestionIds([1, 2], [2, 3])).toEqual([1, 2, 3])
    const many = Array.from({ length: 250 }, (_, index) => index + 1)
    expect(mergeWrongQuestionIds([], many)).toHaveLength(200)
  })

  it('filtra preguntas para modo repaso', () => {
    expect(filterQuestionsForReview(questions, [2]).map((q) => q.id)).toEqual([2])
    expect(filterQuestionsForReview(questions, [])).toEqual([])
  })

  it('no accede a localStorage fuera del navegador', () => {
    expect(readWrongQuestionIds()).toEqual([])
    expect(() => saveWrongQuestionIds([1])).not.toThrow()
  })
})
