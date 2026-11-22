import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  formidable: vi.fn(),
  parse: vi.fn(),
  getMaxPdfSizeBytes: vi.fn(),
}))

vi.mock('formidable', () => ({ default: mocks.formidable }))
vi.mock('../src/lib/server/google-drive', () => ({
  getMaxPdfSizeBytes: mocks.getMaxPdfSizeBytes,
}))

import { firstField, isPdfBuffer, parseMultipartForm } from '../src/lib/server/multipart'

describe('multipart', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getMaxPdfSizeBytes.mockReturnValue(1024)
    mocks.formidable.mockReturnValue({ parse: mocks.parse })
  })

  it(' parsea el formulario con límite PDF', async () => {
    const fields = { titulo: ['Noticia'] }
    const files = {}
    mocks.parse.mockImplementation((_req, callback) => callback(null, fields, files))

    const result = await parseMultipartForm({} as never)

    expect(result).toEqual({ fields, files })
    expect(mocks.formidable).toHaveBeenCalledWith({
      maxFileSize: 1024,
      maxFiles: 1,
      minFileSize: 1,
      maxFields: 10,
      maxFieldsSize: 1024 * 1024,
      allowEmptyFiles: false,
      filter: expect.any(Function),
    })
    const filter = mocks.formidable.mock.calls[0][0].filter
    expect(filter({ mimetype: 'application/pdf' })).toBe(true)
    expect(filter({ mimetype: 'image/png' })).toBe(false)
  })

  it(' rechaza errores de parseo', async () => {
    const error = new Error('too large')
    mocks.parse.mockImplementation((_req, callback) => callback(error, {}, {}))

    await expect(parseMultipartForm({} as never)).rejects.toThrow('too large')
  })

  it(' valida la firma de PDF en el servidor', () => {
    expect(isPdfBuffer(Buffer.from('%PDF-1.4\ncontenido'))).toBe(true)
    expect(isPdfBuffer(Buffer.from('image/png'))).toBe(false)
    expect(isPdfBuffer(Buffer.alloc(0))).toBe(false)
  })

  it(' normaliza campos repetidos', () => {
    expect(firstField(['a', 'b'])).toBe('a')
    expect(firstField('a')).toBe('a')
    expect(firstField(undefined)).toBeUndefined()
  })
})
