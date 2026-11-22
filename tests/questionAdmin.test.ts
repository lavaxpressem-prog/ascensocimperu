import { describe, expect, it } from 'vitest'
import {
  getPageCount,
  normalizeQuestionForSave,
  normalizeQuestionOptions,
  resolveCorrectIndex,
  validateImportedQuestion,
} from '../src/lib/questionAdmin'

describe('questionAdmin helpers', () => {
  it('normaliza opciones como strings u objetos', () => {
    expect(normalizeQuestionOptions(['Uno', ' Dos ', { text: 'Tres' }])).toEqual([
      { id: 'a', text: 'Uno' },
      { id: 'b', text: 'Dos' },
      { id: 'c', text: 'Tres' },
    ])
  })

  it('resuelve el índice correcto por texto antes que por posición', () => {
    const options = [
      { id: 'a', text: 'Uno' },
      { id: 'b', text: 'Dos' },
    ]
    expect(resolveCorrectIndex(options, 'Dos', 0)).toBe(1)
    expect(resolveCorrectIndex(options, '', 1)).toBe(1)
    expect(resolveCorrectIndex(options, 'x', 9)).toBe(0)
  })

  it('normaliza una pregunta para guardar sin inconsistencias', () => {
    const result = normalizeQuestionForSave({
      numero: 0,
      pregunta: '  Pregunta  ',
      opciones: ['Uno', 'Dos'],
      respuesta_correcta: 'Dos',
      indice_correcto: 0,
    })
    expect(result).toEqual({
      numero: 0,
      pregunta: 'Pregunta',
      opciones: [
        { id: 'a', text: 'Uno' },
        { id: 'b', text: 'Dos' },
      ],
      respuesta_correcta: 'Dos',
      indice_correcto: 1,
      ubicacion: '',
      codigo: '',
    })
  })

  it('valida importaciones y calcula paginación', () => {
    expect(() =>
      validateImportedQuestion({ pregunta: 'P1', opciones: ['Uno'] }, 0),
    ).toThrow('al menos dos opciones')
    expect(
      validateImportedQuestion(
        { pregunta: 'P1', opciones: ['Uno', 'Dos'], respuesta_correcta: 'Dos' },
        0,
      ).indice_correcto,
    ).toBe(1)
    expect(getPageCount(250, 100)).toBe(3)
    expect(getPageCount(0, 100)).toBe(1)
  })
})
