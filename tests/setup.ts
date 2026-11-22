import { vi } from 'vitest'

process.env.SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_ANON_KEY = 'fake-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key'
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'fake-anon-key'
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = 'fake@example.iam.gserviceaccount.com'
process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY =
  '-----BEGIN PRIVATE KEY-----\\nfake-key\\n-----END PRIVATE KEY-----'
process.env.GOOGLE_DRIVE_NEWS_FOLDER_ID = 'fake-drive-folder'
process.env.MAX_NEWS_PDF_SIZE_MB = '20'

delete process.env.VERCEL
delete process.env.VERCEL_ENV
delete process.env.VERCEL_URL

vi.stubGlobal('fetch', () => {
  throw new Error('Network access disabled in tests')
})
