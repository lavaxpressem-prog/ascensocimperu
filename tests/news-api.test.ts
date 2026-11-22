import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getServiceClient: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  select: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  deleteEq: vi.fn(),
  eq: vi.fn(),
  countEq: vi.fn(),
  neq: vi.fn(),
  single: vi.fn(),
  parseMultipartForm: vi.fn(),
  firstField: vi.fn(),
  isPdfBuffer: vi.fn(),
  uploadPdfToDrive: vi.fn(),
  replacePdfOnDrive: vi.fn(),
  deleteFileFromDrive: vi.fn(),
  generatePdfFileName: vi.fn(),
  readFileSync: vi.fn(),
  existsSync: vi.fn(),
  unlinkSync: vi.fn(),
}))

vi.mock('../src/lib/server/auth', () => ({
  requireAdmin: mocks.requireAdmin,
  getServiceClient: mocks.getServiceClient,
}))
vi.mock('../src/lib/server/google-drive', () => ({
  uploadPdfToDrive: mocks.uploadPdfToDrive,
  replacePdfOnDrive: mocks.replacePdfOnDrive,
  deleteFileFromDrive: mocks.deleteFileFromDrive,
  generatePdfFileName: mocks.generatePdfFileName,
}))
vi.mock('../src/lib/server/multipart', () => ({
  parseMultipartForm: mocks.parseMultipartForm,
  firstField: mocks.firstField,
  isPdfBuffer: mocks.isPdfBuffer,
}))
vi.mock('fs', () => ({
  default: {
    readFileSync: mocks.readFileSync,
    existsSync: mocks.existsSync,
    unlinkSync: mocks.unlinkSync,
  },
}))

import createHandler from '../api/news/create'
import updateHandler from '../api/news/update'
import deleteFileHandler from '../api/news/delete-file'
import uploadPdfHandler from '../api/news/upload-pdf'
import replacePdfHandler from '../api/news/replace-pdf'

function createRes() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  res.json.mockReturnValue(res)
  return res
}

function createReq(method: string, body?: unknown) {
  return { method, body, headers: {} }
}

const pdfFile = {
  filepath: '/tmp/news.pdf',
  originalFilename: 'noticia.pdf',
  mimetype: 'application/pdf',
  size: 123,
}

const driveResult = {
  fileId: 'drive-1',
  viewUrl: 'https://view',
  downloadUrl: 'https://download',
}

describe('api/news', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})

    mocks.requireAdmin.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@example.com',
      role: 'admin',
      status: 'approved',
    })

    mocks.from.mockReturnValue({
      insert: mocks.insert,
      select: mocks.select,
      update: mocks.update,
      delete: mocks.delete,
    })
    mocks.insert.mockReturnValue({ select: mocks.select })
    mocks.select.mockImplementation((_columns: unknown, options?: { head?: boolean }) =>
      options?.head ? { eq: mocks.countEq } : { eq: mocks.eq, single: mocks.single },
    )
    mocks.eq.mockReturnValue({ single: mocks.single })
    mocks.countEq.mockReturnValue({ neq: mocks.neq })
    mocks.neq.mockResolvedValue({ count: 0, error: null })
    mocks.update.mockReturnValue({ eq: mocks.eq })
    mocks.delete.mockReturnValue({ eq: mocks.deleteEq })
    mocks.deleteEq.mockResolvedValue({ error: null })
    mocks.single.mockResolvedValue({ data: { id: 'news-1' }, error: null })
    mocks.getServiceClient.mockReturnValue({ from: mocks.from })

    mocks.firstField.mockImplementation((value: string | string[] | undefined) =>
      Array.isArray(value) ? value[0] : value,
    )
    mocks.isPdfBuffer.mockReturnValue(true)
    mocks.parseMultipartForm.mockResolvedValue({
      fields: {
        title: ['Noticia'],
        summary: ['Resumen'],
        content: ['Contenido'],
        category: ['Categoria'],
        author: ['Inspector Pérez'],
        status: ['draft'],
      },
      files: { pdf: [pdfFile] },
    })
    mocks.uploadPdfToDrive.mockResolvedValue(driveResult)
    mocks.replacePdfOnDrive.mockResolvedValue(driveResult)
    mocks.deleteFileFromDrive.mockResolvedValue(undefined)
    mocks.generatePdfFileName.mockReturnValue('noticia.pdf')
    mocks.readFileSync.mockReturnValue(Buffer.from('%PDF-1.4\ncontenido'))
    mocks.existsSync.mockReturnValue(false)
  })

  describe('create', () => {
    it(' rechaza metodo no POST', async () => {
      const res = createRes()
      await createHandler(createReq('GET') as never, res as never)
      expect(res.status).toHaveBeenCalledWith(405)
    })

    it(' valida titulo y resumen', async () => {
      const res = createRes()
      await createHandler(createReq('POST', { title: ' ', summary: 'x' }) as never, res as never)
      expect(res.status).toHaveBeenCalledWith(400)

      const res2 = createRes()
      await createHandler(createReq('POST', { title: 'x', summary: ' ' }) as never, res2 as never)
      expect(res2.status).toHaveBeenCalledWith(400)
    })

    it(' crea noticia publicada', async () => {
      const res = createRes()
      await createHandler(
        createReq('POST', {
          title: '  Noticia  ',
          summary: '  Resumen  ',
          content: ' Contenido ',
          category: 'Categoria',
          author: '  Inspector Pérez  ',
          status: 'published',
          is_pdf_public: true,
        }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith({
        message: 'Noticia creada correctamente',
        newsId: 'news-1',
      })
      expect(mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          titulo: 'Noticia',
          summary: 'Resumen',
          autor: 'Inspector Pérez',
          status: 'published',
          is_published: true,
          is_pdf_public: true,
        }),
      )
    })

    it(' reporta error de inserción', async () => {
      mocks.single.mockResolvedValue({ data: null, error: { message: 'db error' } })
      const res = createRes()

      await createHandler(
        createReq('POST', { title: 'Noticia', summary: 'Resumen', status: 'draft' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(500)
      expect(res.json).toHaveBeenCalledWith({ error: 'Error al crear la noticia' })
    })

    it(' transforma excepciones', async () => {
      mocks.insert.mockImplementation(() => {
        throw new Error('boom')
      })
      const res = createRes()

      await createHandler(
        createReq('POST', { title: 'Noticia', summary: 'Resumen' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(500)
    })
  })

  describe('update', () => {
    it(' valida newsId', async () => {
      const res = createRes()
      await updateHandler(createReq('POST', {}) as never, res as never)
      expect(res.status).toHaveBeenCalledWith(400)
    })

    it(' no fija published_at si la noticia ya tenía fecha', async () => {
      mocks.single.mockResolvedValue({
        data: { published_at: '2026-01-01T00:00:00.000Z' },
        error: null,
      })
      const res = createRes()

      await updateHandler(
        createReq('POST', {
          newsId: 'news-1',
          title: 'Nuevo titulo',
          author: '  Nuevo autor  ',
          status: 'published',
          sort_order: 2,
        }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      const updates = mocks.update.mock.calls[0][0]
      expect(updates.titulo).toBe('Nuevo titulo')
      expect(updates.autor).toBe('Nuevo autor')
      expect(updates.status).toBe('published')
      expect(updates.published_at).toBeUndefined()
      expect(updates.sort_order).toBe(2)
    })

    it(' fija published_at al publicar por primera vez', async () => {
      mocks.single.mockResolvedValue({ data: { published_at: null }, error: null })
      const res = createRes()

      await updateHandler(
        createReq('POST', { newsId: 'news-1', status: 'published' }) as never,
        res as never,
      )

      expect(mocks.update.mock.calls[0][0].published_at).toEqual(expect.any(String))
    })

    it(' reporta error de actualización', async () => {
      mocks.eq.mockResolvedValue({ error: { message: 'db error' } })
      const res = createRes()

      await updateHandler(createReq('POST', { newsId: 'news-1' }) as never, res as never)

      expect(res.status).toHaveBeenCalledWith(500)
    })
  })

  describe('delete-file', () => {
    it(' valida id y acción', async () => {
      const res = createRes()
      await deleteFileHandler(
        createReq('POST', { newsId: 1, action: 'delete' }) as never,
        res as never,
      )
      expect(res.status).toHaveBeenCalledWith(400)

      const res2 = createRes()
      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'drop' }) as never,
        res2 as never,
      )
      expect(res2.status).toHaveBeenCalledWith(400)
    })

    it(' reporta noticia no encontrada', async () => {
      mocks.single.mockResolvedValue({ data: null, error: null })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(404)
    })

    it.each([
      ['archive', 'Noticia archivada correctamente', 'archived'],
      ['unarchive', 'Noticia restaurada correctamente', 'draft'],
      ['publish', 'Noticia publicada correctamente', 'published'],
      ['unpublish', 'Noticia despublicada correctamente', 'draft'],
    ])(' aplica acción %s', async (action, message, status) => {
      const res = createRes()
      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith({ message })
      const updates = mocks.update.mock.calls[0][0]
      expect(updates.status).toBe(status)
    })

    it(' elimina la noticia y su PDF cuando no está compartido', async () => {
      mocks.single.mockResolvedValue({
        data: {
          id: 'news-1',
          status: 'draft',
          google_drive_file_id: 'drive-file-123',
        },
        error: null,
      })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith({ message: 'Noticia y PDF eliminados correctamente' })
      expect(mocks.delete).toHaveBeenCalled()
      expect(mocks.deleteFileFromDrive).toHaveBeenCalledWith('drive-file-123')
    })

    it(' conserva el PDF compartido al eliminar la noticia', async () => {
      mocks.single.mockResolvedValue({
        data: { id: 'news-1', google_drive_file_id: 'drive-file-123' },
        error: null,
      })
      mocks.neq.mockResolvedValue({ count: 1, error: null })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(mocks.deleteFileFromDrive).not.toHaveBeenCalled()
      expect(res.json).toHaveBeenCalledWith({
        message: 'Noticia eliminada. El PDF se conserva porque está compartido o no tiene un ID válido.',
      })
    })

    it(' restaura la noticia si falla la eliminación del PDF', async () => {
      const row = { id: 'news-1', status: 'draft', google_drive_file_id: 'drive-file-123' }
      mocks.single.mockResolvedValue({ data: row, error: null })
      mocks.deleteFileFromDrive.mockRejectedValue(new Error('drive down'))
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining(row))
    })

    it(' elimina la referencia y el PDF cuando no está compartido', async () => {
      mocks.single.mockResolvedValue({
        data: {
          id: 'news-1',
          google_drive_file_id: 'drive-file-123',
          pdf_name: 'noticia.pdf',
        },
        error: null,
      })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete_pdf' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith({ message: 'PDF eliminado de Google Drive y referencia actualizada' })
      expect(mocks.update.mock.calls[0][0]).toEqual(
        expect.objectContaining({ google_drive_file_id: null, pdf_name: null }),
      )
      expect(mocks.deleteFileFromDrive).toHaveBeenCalledWith('drive-file-123')
    })

    it(' conserva el PDF compartido al eliminar solo la referencia', async () => {
      mocks.single.mockResolvedValue({
        data: { id: 'news-1', google_drive_file_id: 'drive-file-123' },
        error: null,
      })
      mocks.neq.mockResolvedValue({ count: 1, error: null })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete_pdf' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(200)
      expect(mocks.deleteFileFromDrive).not.toHaveBeenCalled()
    })

    it(' rechaza delete_pdf sin PDF asociado', async () => {
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete_pdf' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it(' no elimina nada si falla la verificación de asociación', async () => {
      mocks.single.mockResolvedValue({
        data: { id: 'news-1', google_drive_file_id: 'drive-file-123' },
        error: null,
      })
      mocks.neq.mockResolvedValue({ count: null, error: { message: 'db error' } })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'delete' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mocks.delete).not.toHaveBeenCalled()
      expect(mocks.deleteFileFromDrive).not.toHaveBeenCalled()
    })

    it(' reporta error de actualización', async () => {
      mocks.eq.mockResolvedValue({ error: { message: 'db error' } })
      const res = createRes()

      await deleteFileHandler(
        createReq('POST', { newsId: 'news-1', action: 'archive' }) as never,
        res as never,
      )

      expect(res.status).toHaveBeenCalledWith(500)
    })
  })

  describe('upload-pdf', () => {
    it(' valida archivo y campos', async () => {
      mocks.parseMultipartForm.mockResolvedValueOnce({ fields: {}, files: {} })
      const res = createRes()
      await uploadPdfHandler(createReq('POST') as never, res as never)
      expect(res.status).toHaveBeenCalledWith(400)

      mocks.parseMultipartForm.mockResolvedValueOnce({
        fields: { title: [' '], summary: ['Resumen'] },
        files: { pdf: [pdfFile] },
      })
      const res2 = createRes()
      await uploadPdfHandler(createReq('POST') as never, res2 as never)
      expect(res2.status).toHaveBeenCalledWith(400)
    })

    it(' rechaza archivos que no son PDF', async () => {
      mocks.isPdfBuffer.mockReturnValueOnce(false)
      const res = createRes()

      await uploadPdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(400)
      expect(mocks.uploadPdfToDrive).not.toHaveBeenCalled()
    })

    it(' crea noticia con PDF', async () => {
      const res = createRes()
      await uploadPdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(200)
      expect(res.json).toHaveBeenCalledWith({
        message: 'Noticia creada correctamente con PDF',
        newsId: 'news-1',
        pdfUrl: 'https://view',
      })
      expect(mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          google_drive_file_id: 'drive-1',
          pdf_name: 'noticia.pdf',
          autor: 'Inspector Pérez',
          status: 'draft',
        }),
      )
    })

    it(' limpia Drive si falla inserción', async () => {
      mocks.single.mockResolvedValue({ data: null, error: { message: 'db error' } })
      const res = createRes()

      await uploadPdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mocks.deleteFileFromDrive).toHaveBeenCalledWith('drive-1')
    })

    it(' limpia Drive si falla subida', async () => {
      mocks.uploadPdfToDrive.mockRejectedValue(new Error('drive down'))
      const res = createRes()

      await uploadPdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mocks.deleteFileFromDrive).not.toHaveBeenCalled()
    })
  })

  describe('replace-pdf', () => {
    it(' valida archivo e id', async () => {
      mocks.parseMultipartForm.mockResolvedValueOnce({ fields: {}, files: {} })
      const res = createRes()
      await replacePdfHandler(createReq('POST') as never, res as never)
      expect(res.status).toHaveBeenCalledWith(400)

      const res2 = createRes()
      await replacePdfHandler(createReq('POST') as never, res2 as never)
      expect(res2.status).toHaveBeenCalledWith(400)
    })

    it(' reemplaza PDF conservando el anterior', async () => {
      mocks.single.mockResolvedValue({
        data: { id: 'news-1', google_drive_file_id: 'old-drive' },
        error: null,
      })
      const res = createRes()
      const fields = { news_id: ['news-1'] }
      mocks.parseMultipartForm.mockResolvedValue({ fields, files: { pdf: [pdfFile] } })

      await replacePdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(200)
      expect(mocks.replacePdfOnDrive).toHaveBeenCalledWith(
        'old-drive',
        expect.any(Buffer),
        'noticia.pdf',
        'application/pdf',
      )
      expect(mocks.deleteFileFromDrive).not.toHaveBeenCalled()
    })

    it(' reporta noticia no encontrada', async () => {
      mocks.single.mockResolvedValue({ data: null, error: null })
      const res = createRes()
      mocks.parseMultipartForm.mockResolvedValue({
        fields: { news_id: ['news-1'] },
        files: { pdf: [pdfFile] },
      })

      await replacePdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(404)
    })

    it(' elimina nuevo archivo si falla actualización', async () => {
      mocks.single.mockResolvedValue({
        data: { id: 'news-1', google_drive_file_id: 'old-drive' },
        error: null,
      })
      mocks.update.mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: { message: 'db error' } }),
      })
      const res = createRes()
      mocks.parseMultipartForm.mockResolvedValue({
        fields: { news_id: ['news-1'] },
        files: { pdf: [pdfFile] },
      })

      await replacePdfHandler(createReq('POST') as never, res as never)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mocks.deleteFileFromDrive).toHaveBeenCalledWith('drive-1')
    })
  })
})
