import type { DashboardStats, Noticia } from './supabase'

export interface DashboardProgressItem {
  label: string
  ratio: string
  percent: number
}

export function calculatePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)))
}

export function formatDashboardDate(value: string | null | undefined): string {
  if (!value) return 'Sin datos'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sin datos'
  const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC']
  return `${String(date.getDate()).padStart(2, '0')}${months[date.getMonth()]}${date.getFullYear()}`
}

export function getDashboardProgress(stats: DashboardStats | null): DashboardProgressItem[] {
  const exams = Math.max(0, stats?.total_examenes ?? 0)
  const questions = Math.max(0, stats?.preguntas_respondidas ?? 0)
  const correct = Math.max(0, stats?.preguntas_correctas ?? 0)
  const approved = Math.max(0, stats?.examenes_aprobados ?? 0)
  const simulators = Math.max(0, stats?.simuladores_realizados ?? 0)

  return [
    {
      label: 'Precisión de respuestas',
      ratio: `${correct}/${questions}`,
      percent: calculatePercent(correct, questions),
    },
    {
      label: 'Exámenes aprobados',
      ratio: `${approved}/${exams}`,
      percent: calculatePercent(approved, exams),
    },
    {
      label: 'Simuladores realizados',
      ratio: `${simulators}/${exams}`,
      percent: calculatePercent(simulators, exams),
    },
  ]
}

export function getNewsSnippet(news: Noticia): string {
  return news.summary || news.descripcion || 'Sin resumen disponible'
}

export function getPublicNewsLink(news: Noticia): string | null {
  if (!news.is_pdf_public) return null
  return news.google_drive_view_url || news.google_drive_download_url || news.pdf_url || null
}
