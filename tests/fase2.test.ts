import { describe, expect, it } from 'vitest'
import {
  PDF_REPLACEMENT_STEPS,
  isPublishedNews,
  normalizeAdminUserBody,
  normalizeNewsStatus,
  normalizeNewsUpdate,
  publicationPatch,
  selectUnseenQuestions,
  sessionDurationSeconds,
} from '../src/lib/fase2'

describe('fase2 noticias', () => {
  it(' status published es canónico', () => {
    expect(normalizeNewsStatus({ status: 'published', is_published: false })).toBe('published')
    expect(isPublishedNews({ status: 'published', is_published: false })).toBe(true)
  })

  it(' status draft y archived se respetan', () => {
    expect(normalizeNewsStatus({ status: 'draft', is_published: true })).toBe('draft')
    expect(normalizeNewsStatus({ status: 'archived', is_published: true })).toBe('archived')
  })

  it(' is_published legacy se respeta', () => {
    expect(normalizeNewsStatus({ status: null, is_published: true })).toBe('published')
    expect(isPublishedNews({ status: null, is_published: true })).toBe(true)
  })

  it(' estado ausente o archivado no se publica', () => {
    expect(normalizeNewsStatus({})).toBe('draft')
    expect(isPublishedNews({ status: 'archived', is_published: true })).toBe(false)
  })

  it(' actualizaciones sincronizan status e is_published', () => {
    expect(normalizeNewsUpdate({ is_published: true })).toEqual({
      is_published: true,
      status: 'published',
    })
    expect(normalizeNewsUpdate({ status: 'draft', is_published: true })).toEqual({
      status: 'draft',
      is_published: false,
    })
    expect(normalizeNewsUpdate({ status: 'published' })).toEqual({
      status: 'published',
      is_published: true,
    })
    expect(normalizeNewsUpdate({ titulo: 'x' })).toEqual({ titulo: 'x' })
  })

  it(' publicationPatch mantiene compatibilidad', () => {
    expect(publicationPatch('published')).toEqual({ status: 'published', is_published: true })
    expect(publicationPatch('draft')).toEqual({ status: 'draft', is_published: false })
    expect(publicationPatch('archived')).toEqual({ status: 'archived', is_published: false })
  })
})

describe('fase2 preguntas y sesiones', () => {
  it(' selección excluye recientes y duplicados', () => {
    const rows = [{ id: 1 }, { id: 2 }, { id: 2 }, { id: 3 }, { id: 4 }]
    expect(selectUnseenQuestions(rows, [2], 2)).toEqual([{ id: 1 }, { id: 3 }])
  })

  it(' selección respeta la cantidad solicitada', () => {
    const rows = [{ id: 1 }, { id: 2 }, { id: 3 }]
    expect(selectUnseenQuestions(rows, [], 10).length).toBe(3)
  })

  it(' duración nunca es negativa', () => {
    const login = '2026-11-19T10:00:00.000Z'
    expect(sessionDurationSeconds(login, Date.parse('2026-11-19T10:01:30.000Z'))).toBe(90)
    expect(sessionDurationSeconds('fecha-invalida', Date.now())).toBe(0)
    expect(sessionDurationSeconds(login, Date.parse('2026-11-19T09:00:00.000Z'))).toBe(0)
  })
})

describe('fase2 PDF y administración', () => {
  it(' reemplazo conserva el archivo anterior', () => {
    expect(PDF_REPLACEMENT_STEPS).toEqual([
      'upload_new_pdf',
      'update_noticia_metadata',
      'keep_existing_pdf',
    ])
    expect(PDF_REPLACEMENT_STEPS.some((step) => step.includes('delete'))).toBe(false)
  })

  it(' normaliza payload camelCase y aplica whitelist de rol', () => {
    const result = normalizeAdminUserBody({
      email: '  admin@example.com ',
      password: 'secret123',
      nombre: '  Ana ',
      apellido_paterno: ' Pérez ',
      apellidoMaterno: ' López ',
      cip: ' 123456 ',
      role: 'root',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value).toEqual({
        email: 'admin@example.com',
        password: 'secret123',
        nombre: 'Ana',
        apellidoPaterno: 'Pérez',
        apellidoMaterno: 'López',
        cip: '123456',
        role: 'user',
      })
    }
  })

  it(' rechaza email inválido y contraseña corta', () => {
    expect(
      normalizeAdminUserBody({
        email: 'no-email',
        password: 'secret123',
        nombre: 'Ana',
        cip: '123456',
      }).ok,
    ).toBe(false)

    expect(
      normalizeAdminUserBody({
        email: 'ana@example.com',
        password: '123',
        nombre: 'Ana',
        cip: '123456',
      }).ok,
    ).toBe(false)
  })

  it(' rechaza campos obligatorios faltantes', () => {
    const cases: Record<string, unknown>[] = [
      { password: 'secret123', nombre: 'Ana', cip: '123456' },
      { email: 'ana@example.com', nombre: 'Ana', cip: '123456' },
      { email: 'ana@example.com', password: 'secret123', cip: '123456' },
      { email: 'ana@example.com', password: 'secret123', nombre: 'Ana' },
    ]

    for (const body of cases) {
      expect(normalizeAdminUserBody(body).ok).toBe(false)
    }
  })
})
