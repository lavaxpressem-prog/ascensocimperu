import { describe, expect, it } from 'vitest'
import {
  formatAuditDate,
  formatAuditDuration,
  formatExamTime,
  getDateRange,
} from '../src/lib/dateUtils'

const now = new Date('2026-11-19T12:00:00.000Z')

describe('dateUtils', () => {
  it(' calcula rangos por periodo', () => {
    expect(getDateRange('all', undefined, undefined, now)).toEqual({ from: null, to: null })
    expect(getDateRange('24h', undefined, undefined, now)).toEqual({
      from: '2026-11-18T12:00:00.000Z',
      to: now.toISOString(),
    })
    expect(getDateRange('7d', undefined, undefined, now)).toEqual({
      from: '2026-11-12T12:00:00.000Z',
      to: now.toISOString(),
    })
    expect(getDateRange('30d', undefined, undefined, now)).toEqual({
      from: '2026-10-20T12:00:00.000Z',
      to: now.toISOString(),
    })
  })

  it(' calcula rango personalizado con cierre de día', () => {
    expect(getDateRange('custom', '2026-11-01', '2026-11-15', now)).toEqual({
      from: '2026-11-01',
      to: '2026-11-15T23:59:59Z',
    })
    expect(getDateRange('custom', undefined, undefined, now)).toEqual({ from: null, to: null })
  })

  it(' formatea duraciones y tiempos de examen', () => {
    expect(formatAuditDuration(null)).toBe('0m')
    expect(formatAuditDuration(0)).toBe('0m')
    expect(formatAuditDuration(90)).toBe('1m')
    expect(formatAuditDuration(3661)).toBe('1h 1m')
    expect(formatExamTime(0)).toBe('0:00')
    expect(formatExamTime(65)).toBe('1:05')
  })

  it(' formatea fechas de auditoría', () => {
    const formatted = formatAuditDate('2026-11-19T12:00:00.000Z')
    expect(formatted).toContain('2026')
    expect(formatted).toContain('19')
  })
})
