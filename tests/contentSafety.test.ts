import { describe, expect, it } from 'vitest'
import { buildWhatsAppUrl, normalizePeruPhone, safeHttpUrl } from '../src/lib/contentSafety'

describe('contentSafety', () => {
  it('acepta solo URLs http(s)', () => {
    expect(safeHttpUrl('https://example.com/archivo.pdf')).toBe('https://example.com/archivo.pdf')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('no-url')).toBeNull()
  })

  it('normaliza teléfonos peruanos', () => {
    expect(normalizePeruPhone('987 654 321')).toBe('987654321')
    expect(normalizePeruPhone('+51 987 654 321')).toBe('987654321')
    expect(normalizePeruPhone('123')).toBeNull()
  })

  it('construye enlaces de WhatsApp válidos', () => {
    expect(buildWhatsAppUrl('+51 987 654 321')).toBe('https://wa.me/51987654321')
    expect(buildWhatsAppUrl('987654321', 'Hola')).toBe('https://wa.me/51987654321?text=Hola')
    expect(buildWhatsAppUrl('123')).toBeNull()
  })
})
