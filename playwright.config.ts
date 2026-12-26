import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://127.0.0.1:4199', channel: 'chromium', reducedMotion: 'reduce' },
  workers: 1,
  webServer: [
    {
      command: 'npm run dev -- --bypass-lock --port 4199 --strictPort --host 127.0.0.1',
      port: 4199,
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    },
    {
      command: 'npm run dev -- --bypass-lock --port 4200 --strictPort --host 127.0.0.1',
      port: 4200,
      env: {
        VITE_SUPABASE_URL: 'https://project.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      },
    },
  ],
})
