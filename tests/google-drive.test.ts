import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  GoogleAuth: vi.fn(),
  drive: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteFile: vi.fn(),
}))

vi.mock('googleapis', () => ({
  google: {
    auth: { GoogleAuth: mocks.GoogleAuth },
    drive: mocks.drive,
  },
}))

import {
  MAX_NEWS_PDF_SIZE_MB,
  deleteFileFromDrive,
  generatePdfFileName,
  getDriveService,
  getMaxPdfSizeBytes,
  getNewsFolderId,
  replacePdfOnDrive,
  uploadPdfToDrive,
} from '../src/lib/server/google-drive'

describe('google-drive', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.create.mockResolvedValue({ data: { id: 'file-1' } })
    mocks.update.mockResolvedValue({ data: { id: 'old-file-123' } })
    mocks.deleteFile.mockResolvedValue({})
    mocks.drive.mockReturnValue({
      files: { create: mocks.create, update: mocks.update, delete: mocks.deleteFile },
    })
  })

  it(' configura credenciales y reutiliza el cliente', () => {
    const first = getDriveService()
    const second = getDriveService()

    expect(first).toBe(second)
    expect(mocks.GoogleAuth).toHaveBeenCalledWith({
      credentials: {
        client_email: 'fake@example.iam.gserviceaccount.com',
        private_key: expect.stringContaining('BEGIN PRIVATE KEY'),
      },
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    })
  })

  it(' expone carpeta y tamaño máximo', () => {
    expect(getNewsFolderId()).toBe('fake-drive-folder')
    expect(MAX_NEWS_PDF_SIZE_MB).toBe(20)
    expect(getMaxPdfSizeBytes()).toBe(20 * 1024 * 1024)
  })

  it(' sube PDF y genera URLs por defecto', async () => {
    const result = await uploadPdfToDrive(Buffer.from('pdf'), 'noticia.pdf', 'application/pdf')

    expect(result).toEqual({
      fileId: 'file-1',
      viewUrl: 'https://drive.google.com/file/d/file-1/view',
      downloadUrl: 'https://drive.google.com/uc?export=download&id=file-1',
    })
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: { name: 'noticia.pdf', parents: ['fake-drive-folder'] },
        media: { mimeType: 'application/pdf', body: expect.any(Buffer) },
        fields: 'id, webViewLink, webContentLink',
      }),
    )
  })

  it(' usa enlaces devueltos por Drive', async () => {
    mocks.create.mockResolvedValue({
      data: {
        id: 'file-2',
        webViewLink: 'https://view',
        webContentLink: 'https://download',
      },
    })

    const result = await uploadPdfToDrive(Buffer.from('pdf'), 'n.pdf', 'application/pdf')

    expect(result).toEqual({
      fileId: 'file-2',
      viewUrl: 'https://view',
      downloadUrl: 'https://download',
    })
  })

  it(' falla si Drive no devuelve id', async () => {
    mocks.create.mockResolvedValue({ data: {} })

    await expect(uploadPdfToDrive(Buffer.from('pdf'), 'n.pdf', 'application/pdf')).rejects.toThrow(
      'Google Drive did not return a file id',
    )
  })

  it(' elimina archivo', async () => {
    await deleteFileFromDrive('file-1')
    expect(mocks.deleteFile).toHaveBeenCalledWith({ fileId: 'file-1' })
  })

  it(' reemplaza el PDF existente sin crear otro archivo', async () => {
    const result = await replacePdfOnDrive(
      'old-file-123',
      Buffer.from('%PDF-1.4\nnew'),
      'nuevo.pdf',
      'application/pdf',
    )

    expect(result.fileId).toBe('old-file-123')
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: 'old-file-123',
        requestBody: { name: 'nuevo.pdf' },
        media: { mimeType: 'application/pdf', body: expect.any(Buffer) },
        fields: 'id, webViewLink, webContentLink',
      }),
    )
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.deleteFile).not.toHaveBeenCalled()
  })

  it(' crea un archivo si el PDF anterior ya no existe', async () => {
    mocks.update.mockRejectedValueOnce({ code: 404 })

    const result = await replacePdfOnDrive(
      'old-file-123',
      Buffer.from('%PDF-1.4\nnew'),
      'nuevo.pdf',
      'application/pdf',
    )

    expect(result.fileId).toBe('file-1')
    expect(mocks.create).toHaveBeenCalled()
  })

  it(' genera nombres seguros', () => {
    const name = generatePdfFileName('Mi Noticia!.pdf')
    expect(name).toMatch(/^noticia-\d{4}-\d{2}-\d{2}-[a-f0-9]{8}-Mi_Noticia_\.pdf\.pdf$/)
  })
})
