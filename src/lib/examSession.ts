import type { Question } from './supabase'

const WRONG_QUESTIONS_KEY = 'ascensocim.wrongQuestionIds.v1'
const MAX_REVIEW_QUESTIONS = 200

export function parseWrongQuestionIds(raw: string | null | undefined): number[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return Array.from(
      new Set(
        parsed
          .filter((value): value is number | string => typeof value === 'number' || typeof value === 'string')
          .map((value) => Number(value))
          .filter((value) => Number.isInteger(value) && value > 0),
      ),
    ).slice(-MAX_REVIEW_QUESTIONS)
  } catch {
    return []
  }
}

export function mergeWrongQuestionIds(current: number[], failed: number[]): number[] {
  return Array.from(new Set([...current, ...failed])).slice(-MAX_REVIEW_QUESTIONS)
}

export function filterQuestionsForReview(questions: Question[], ids: number[]): Question[] {
  if (ids.length === 0) return []
  const wanted = new Set(ids)
  return questions.filter((question) => wanted.has(question.id))
}

export function readWrongQuestionIds(): number[] {
  if (typeof window === 'undefined') return []
  return parseWrongQuestionIds(window.localStorage.getItem(WRONG_QUESTIONS_KEY))
}

export function saveWrongQuestionIds(ids: number[]): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(WRONG_QUESTIONS_KEY, JSON.stringify(ids))
}
