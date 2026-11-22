import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: 'coverage',
      include: [
        'src/lib/accessPolicy.ts',
        'src/lib/fase2.ts',
        'src/lib/validation.ts',
        'src/lib/dateUtils.ts',
        'src/lib/dashboard.ts',
        'src/lib/exam.ts',
        'src/lib/examSession.ts',
        'src/lib/questionAdmin.ts',
        'src/lib/systemFlags.ts',
        'src/lib/contentSafety.ts',
        'src/lib/audioUtils.ts',
        'src/lib/audioSpeech.ts',
        'src/lib/speechFallback.ts',
        'src/lib/server/**/*.ts',
        'api/**/*.ts',
      ],
      exclude: ['**/*.d.ts', 'api/news/auth.ts', 'api/news/google-drive.ts'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80,
      },
    },
  },
})
