import { describe, expect, it } from 'vitest'
import { createSimplePdf } from '../src/lib/pdfExport'

describe('createSimplePdf', () => {
  it(' genera un PDF con xref válido', async () => {
    const blob = createSimplePdf(['REPORTE DE AUDITORIA', 'Linea con acentos: Pérez'])
    const buffer = Buffer.from(await blob.arrayBuffer())
    const text = buffer.toString('latin1')

    expect(blob.type).toBe('application/pdf')
    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.endsWith('%%EOF\n')).toBe(true)
    expect(text).toContain('REPORTE DE AUDITORIA')

    const startxref = text.match(/startxref\n(\d+)\n%%EOF\n$/)
    if (!startxref) throw new Error('startxref no encontrado')
    const xrefOffset = Number(startxref[1])
    expect(text.slice(xrefOffset, xrefOffset + 4)).toBe('xref')

    const sizeMatch = text.slice(xrefOffset).match(/\/Size (\d+)/)
    if (!sizeMatch) throw new Error('/Size no encontrado')
    const size = Number(sizeMatch[1])
    const entries = text.slice(xrefOffset).split('\r\n')

    expect(entries[0].endsWith('0000000000 65535 f ')).toBe(true)
    for (let i = 1; i < size; i += 1) {
      const objectOffset = Number(entries[i].slice(0, 10))
      expect(text.slice(objectOffset).startsWith(`${i} 0 obj`)).toBe(true)
    }
  })

  it(' pagina cuando hay muchas líneas', async () => {
    const lines = Array.from({ length: 120 }, (_, i) => `Registro ${i + 1}`)
    const text = Buffer.from(await createSimplePdf(lines).arrayBuffer()).toString('latin1')

    expect(text).toMatch(/\/Count 3/)
    expect(text).toContain('Registro 120')
  })
})
