import { describe, expect, it } from 'vitest'
import {
  calculatePercent,
  formatDashboardDate,
  getDashboardProgress,
  getNewsSnippet,
  getPublicNewsLink,
} from '../src/lib/dashboard'
import type { DashboardStats, Noticia } from '../src/lib/supabase'

const stats: DashboardStats = {
  dias_estudiados: 4,
  horas_estudio: 6.5,
  ultimo_estudio: '2026-11-18T15:30:00.000Z',
  promedio_aprendizaje: 78,
  total_examenes: 10,
  preguntas_respondidas: 40,
  examenes_aprobados: 7,
  simuladores_realizados: 3,
  preguntas_correctas: 30,
}

const news = {
  id: 'news-1',
  titulo: 'Nueva resolución',
  descripcion: 'Descripción completa',
  categoria: 'Resolucion',
  fuente: 'CIM',
  estado: null,
  fecha_publicacion: '2026-11-10T00:00:00.000Z',
  pdf_url: '/legacy.pdf',
  imagen_url: null,
  is_published: true,
  autor: null,
  created_at: '2026-11-10T00:00:00.000Z',
  google_drive_file_id: 'drive-1',
  google_drive_view_url: 'https://drive.example/view',
  google_drive_download_url: 'https://drive.example/download',
  pdf_name: 'resolucion.pdf',
  pdf_mime_type: 'application/pdf',
  pdf_size: 1000,
  uploaded_by: 'admin',
  sort_order: 0,
  status: 'published',
  is_pdf_public: true,
  published_at: '2026-11-10T00:00:00.000Z',
  updated_at: null,
  summary: 'Resumen corto',
} satisfies Noticia

describe('dashboard helpers', () => {
  it('calcula porcentajes reales y los limita al rango válido', () => {
    expect(calculatePercent(30, 40)).toBe(75)
    expect(calculatePercent(5, 0)).toBe(0)
    expect(calculatePercent(150, 100)).toBe(100)
    expect(calculatePercent(-1, 10)).toBe(0)
  })

  it('formatea fechas válidas y marca fechas inválidas como sin datos', () => {
    expect(formatDashboardDate('2026-11-18T15:30:00.000Z')).toMatch(/^\d{2}[A-Z]{3}\d{4}$/)
    expect(formatDashboardDate('fecha-invalida')).toBe('Sin datos')
    expect(formatDashboardDate(null)).toBe('Sin datos')
  })

  it('construye barras de progreso con datos reales del RPC', () => {
    expect(getDashboardProgress(stats)).toEqual([
      { label: 'Precisión de respuestas', ratio: '30/40', percent: 75 },
      { label: 'Exámenes aprobados', ratio: '7/10', percent: 70 },
      { label: 'Simuladores realizados', ratio: '3/10', percent: 30 },
    ])
    expect(getDashboardProgress(null).every((item) => item.percent === 0)).toBe(true)
  })

  it('usa el resumen público y solo expone enlaces de PDF públicos', () => {
    expect(getNewsSnippet(news)).toBe('Resumen corto')
    expect(getPublicNewsLink(news)).toBe('https://drive.example/view')
    expect(getPublicNewsLink({ ...news, is_pdf_public: false })).toBeNull()
    expect(
      getPublicNewsLink({ ...news, google_drive_view_url: null, google_drive_download_url: null }),
    ).toBe('/legacy.pdf')
  })
})
