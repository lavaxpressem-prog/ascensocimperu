export interface QuestionOptionInput {
  id: string
  text: string
}

export interface QuestionFormInput {
  numero: number
  pregunta: string
  opciones: string[] | QuestionOptionInput[] | unknown
  respuesta_correcta: string
  indice_correcto: number
  ubicacion?: string
  codigo?: string
}

export interface NormalizedQuestionInput {
  numero: number
  pregunta: string
  opciones: QuestionOptionInput[]
  respuesta_correcta: string
  indice_correcto: number
  ubicacion: string
  codigo: string
}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f']

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function normalizeQuestionOptions(input: unknown): QuestionOptionInput[] {
  if (!Array.isArray(input)) return []
  return input
    .map((raw, index) => {
      if (typeof raw === 'string') {
        return { id: LETTERS[index] ?? String(index), text: raw.trim() }
      }
      const record = asRecord(raw)
      if (!record) return null
      const text = typeof record.text === 'string' ? record.text.trim() : ''
      const id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : LETTERS[index] ?? String(index)
      return text ? { id, text } : null
    })
    .filter((option): option is QuestionOptionInput => option !== null)
    .map((option, index) => ({
      id: LETTERS[index] ?? String(index),
      text: option.text,
    }))
}

export function resolveCorrectIndex(
  options: QuestionOptionInput[],
  answer: string,
  index: number,
): number {
  const answerText = answer.trim().toLowerCase()
  const byText = answerText
    ? options.findIndex(
        (option) =>
          option.text.toLowerCase() === answerText || option.id.toLowerCase() === answerText,
      )
    : -1
  if (byText >= 0) return byText
  if (Number.isInteger(index) && index >= 0 && index < options.length) return index
  return 0
}

export function normalizeQuestionForSave(form: QuestionFormInput): NormalizedQuestionInput {
  const opciones = normalizeQuestionOptions(form.opciones)
  const indice_correcto = resolveCorrectIndex(
    opciones,
    form.respuesta_correcta,
    form.indice_correcto,
  )

  return {
    numero: Number.isFinite(form.numero) && form.numero > 0 ? Math.trunc(form.numero) : 0,
    pregunta: form.pregunta.trim(),
    opciones,
    respuesta_correcta: opciones[indice_correcto]?.text ?? form.respuesta_correcta.trim(),
    indice_correcto,
    ubicacion: form.ubicacion?.trim() ?? '',
    codigo: form.codigo?.trim() ?? '',
  }
}

export function validateImportedQuestion(raw: unknown, index: number): NormalizedQuestionInput {
  const record = asRecord(raw)
  if (!record) throw new Error(`Fila ${index + 1}: no es un objeto válido`)

  const pregunta = typeof record.pregunta === 'string' ? record.pregunta.trim() : ''
  if (!pregunta) throw new Error(`Fila ${index + 1}: falta la pregunta`)

  const numero = typeof record.numero === 'number' ? record.numero : index + 1
  const respuesta_correcta =
    typeof record.respuesta_correcta === 'string' ? record.respuesta_correcta : ''
  const indice_correcto =
    typeof record.indice_correcto === 'number' ? record.indice_correcto : 0
  const normalized = normalizeQuestionForSave({
    numero,
    pregunta,
    opciones: record.opciones,
    respuesta_correcta,
    indice_correcto,
    ubicacion: typeof record.ubicacion === 'string' ? record.ubicacion : '',
    codigo: typeof record.codigo === 'string' ? record.codigo : '',
  })

  if (normalized.opciones.length < 2) {
    throw new Error(`Fila ${index + 1}: debe tener al menos dos opciones`)
  }

  return normalized
}

export function getPageCount(total: number, pageSize: number): number {
  if (pageSize <= 0) return 1
  return Math.max(1, Math.ceil(total / pageSize))
}
