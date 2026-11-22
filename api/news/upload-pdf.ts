import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { IncomingMessage } from 'http'
import fs from 'fs'
import { requireAdmin, getServiceClient } from '../../src/lib/server/auth'
import {
  deleteFileFromDrive,
  generatePdfFileName,
  uploadPdfToDrive,
} from '../../src/lib/server/google-drive'
import { firstField, isPdfBuffer, parseMultipartForm } from '../../src/lib/server/multipart'
import { normalizeNewsStatus, publicationPatch } from '../../src/lib/fase2'

export const config = {
  api: {
    bodyParser: false,
  },
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const user = await requireAdmin(req, res)
  if (!user) return

  let uploadedFileId: string | null = null
  let tempFilePaths: string[] = []

  try {
    const { fields, files } = await parseMultipartForm(req as unknown as IncomingMessage)

    const pdfFile = files.pdf?.[0]
    if (!pdfFile) {
      return res.status(400).json({ error: 'No se ha proporcionado un archivo PDF' })
    }
    tempFilePaths = Array.from(
      new Set(
        Object.values(files)
          .flat()
          .map((file) => file?.filepath)
          .filter((filePath): filePath is string => Boolean(filePath)),
      ),
    )

    const title = firstField(fields.title)
    const summary = firstField(fields.summary)
    const content = firstField(fields.content)
    const category = firstField(fields.category)
    const author = firstField(fields.author)
    const status = firstField(fields.status)
    const isPdfPublic = firstField(fields.is_pdf_public) === 'true'
    const publicationStatus = normalizeNewsStatus({ status })

    if (!title?.trim()) {
      return res.status(400).json({ error: 'El título es requerido' })
    }

    if (!summary?.trim()) {
      return res.status(400).json({ error: 'El resumen es requerido' })
    }

    const fileBuffer = fs.readFileSync(pdfFile.filepath)
    if (!isPdfBuffer(fileBuffer)) {
      return res.status(400).json({ error: 'El archivo debe ser un PDF válido' })
    }
    const pdfName = generatePdfFileName(pdfFile.originalFilename || 'noticia.pdf')
    const mimeType = 'application/pdf'

    const driveResult = await uploadPdfToDrive(fileBuffer, pdfName, mimeType)
    uploadedFileId = driveResult.fileId

    const serviceClient = getServiceClient()
    const newsData: Record<string, unknown> = {
      titulo: title.trim(),
      descripcion: content?.trim() || '',
      categoria: category || 'Noticia',
      fuente: 'Admin',
      autor: author?.trim() || null,
      estado: 'Vigente',
      fecha_publicacion: new Date().toISOString().split('T')[0],
      uploaded_by: user.id,
      ...publicationPatch(publicationStatus),
      published_at: publicationStatus === 'published' ? new Date().toISOString() : null,
      is_pdf_public: isPdfPublic,
      summary: summary.trim(),
      google_drive_file_id: driveResult.fileId,
      google_drive_view_url: driveResult.viewUrl,
      google_drive_download_url: driveResult.downloadUrl,
      pdf_name: pdfName,
      pdf_mime_type: mimeType,
      pdf_size: pdfFile.size,
    }

    const { data: newsResult, error: newsError } = await serviceClient
      .from('noticias')
      .insert(newsData)
      .select('id')
      .single()

    if (newsError) {
      console.error('[upload-pdf] News insert error:', newsError.message)
      try {
        await deleteFileFromDrive(driveResult.fileId)
      } catch (cleanupErr) {
        console.error('[upload-pdf] Cleanup failed:', cleanupErr)
      }
      uploadedFileId = null
      return res.status(500).json({ error: 'Error al guardar la noticia' })
    }

    return res.status(200).json({
      message: 'Noticia creada correctamente con PDF',
      newsId: newsResult.id,
      pdfUrl: driveResult.viewUrl,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    console.error('[upload-pdf] Unexpected error:', message)

    if (uploadedFileId) {
      try {
        await deleteFileFromDrive(uploadedFileId)
      } catch (cleanupErr) {
        console.error('[upload-pdf] Cleanup failed:', cleanupErr)
      }
    }

    return res.status(500).json({ error: 'Error al subir el PDF. Inténtalo nuevamente.' })
  } finally {
    for (const filePath of tempFilePaths) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      } catch (cleanupErr) {
        console.error('[upload-pdf] Temp cleanup failed:', cleanupErr)
      }
    }
  }
}
