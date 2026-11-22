export interface ExamQuestionLike {
  id: number | string
  correctOption: string
}

export interface ExamResult {
  correct: number
  total: number
  percentage: number
}

export function calculateExamResult(
  questions: ExamQuestionLike[],
  selectedOptions: Record<string, string>,
): ExamResult {
  const correct = questions.filter(
    (question) => selectedOptions[String(question.id)] === question.correctOption,
  ).length
  const total = questions.length
  return {
    correct,
    total,
    percentage: total > 0 ? Math.round((correct / total) * 100) : 0,
  }
}

export function elapsedSeconds(startedAt: Date | null, now: number = Date.now()): number {
  if (!startedAt) return 0
  const started = startedAt.getTime()
  if (!Number.isFinite(started)) return 0
  return Math.max(0, Math.floor((now - started) / 1000))
}
