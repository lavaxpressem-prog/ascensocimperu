import { google } from 'googleapis'
import type { drive_v3 } from 'googleapis'

const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n')
const folderId = process.env.GOOGLE_DRIVE_NEWS_FOLDER_ID
const parsedMaxSize = Number.parseInt(process.env.MAX_NEWS_PDF_SIZE_MB || '20', 10)
const maxSizeMb = Number.isFinite(parsedMaxSize) && parsedMaxSize > 0 ? parsedMaxSize : 20

let cachedDrive: drive_v3.Drive | null = null

export function getDriveService(): drive_v3.Drive {
  if (cachedDrive) return cachedDrive

  if (!email || !privateKey) {
    throw new Error('Google Drive credentials not configured')
  }

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: email,
      private_key: privateKey,
    },
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  })

  cachedDrive = google.drive({ version: 'v3', auth })
  return cachedDrive
}

export function getNewsFolderId(): string {
  if (!folderId) {
    throw new Error('GOOGLE_DRIVE_NEWS_FOLDER_ID not configured')
  }
  return folderId
}

export function getMaxPdfSizeBytes(): number {
  return maxSizeMb * 1024 * 1024
}

export async function uploadPdfToDrive(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
): Promise<{ fileId: string; viewUrl: string; downloadUrl: string }> {
  const drive = getDriveService()
  const targetFolder = getNewsFolderId()

  const response = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [targetFolder],
    },
    media: {
      mimeType,
      body: Buffer.from(fileBuffer),
    },
    fields: 'id, webViewLink, webContentLink',
  })

  const fileId = response.data.id
  if (!fileId) {
    throw new Error('Google Drive did not return a file id')
  }

  return {
    fileId,
    viewUrl: response.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`,
    downloadUrl:
      response.data.webContentLink || `https://drive.google.com/uc?export=download&id=${fileId}`,
  }
}

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/

function isDriveNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { code?: number; response?: { status?: number } }
  return candidate.code === 404 || candidate.response?.status === 404
}

function driveLinks(
  fileId: string,
  data: { webViewLink?: string | null; webContentLink?: string | null },
) {
  return {
    fileId,
    viewUrl: data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`,
    downloadUrl: data.webContentLink || `https://drive.google.com/uc?export=download&id=${fileId}`,
  }
}

export async function deleteFileFromDrive(fileId: string): Promise<void> {
  const drive = getDriveService()
  await drive.files.delete({ fileId })
}

export async function replacePdfOnDrive(
  oldFileId: string | null,
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
): Promise<{ fileId: string; viewUrl: string; downloadUrl: string }> {
  if (oldFileId && DRIVE_ID_PATTERN.test(oldFileId)) {
    const drive = getDriveService()
    try {
      const response = await drive.files.update({
        fileId: oldFileId,
        requestBody: { name: fileName },
        media: { mimeType, body: Buffer.from(fileBuffer) },
        fields: 'id, webViewLink, webContentLink',
      })
      return driveLinks(response.data.id || oldFileId, response.data)
    } catch (error) {
      if (!isDriveNotFound(error)) throw error
    }
  }

  return uploadPdfToDrive(fileBuffer, fileName, mimeType)
}

export function generatePdfFileName(originalName: string): string {
  const timestamp = new Date().toISOString().split('T')[0]
  const uuid = crypto.randomUUID().split('-')[0]
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)
  return `noticia-${timestamp}-${uuid}-${safeName}.pdf`
}

export { maxSizeMb as MAX_NEWS_PDF_SIZE_MB }
