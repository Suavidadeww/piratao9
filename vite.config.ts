import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  for (const [key, value] of Object.entries(env)) {
    if (
      value &&
      (/service_role|secret|private_key/i.test(key) ||
        value.startsWith('sb_secret_') ||
        value.startsWith('eyJ') ||
        (key === 'VITE_SUPABASE_PUBLISHABLE_KEY' && !value.startsWith('sb_publishable_')))
    )
      throw Error('Configuração pública inválida em ' + key)
  }
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'piratao9-static-worker',
        apply: 'build',
        generateBundle(_, bundle) {
          const worker = readFileSync('scripts/sw.js', 'utf8')
          const hash = createHash('sha256').update(worker + Object.keys(bundle).sort().join(','))
          for (const name of [
            'offline.html',
            'manifest.webmanifest',
            'icon-192.png',
            'icon-512.png',
            'logo.svg',
            'maskable-512.png',
            'favicon.svg',
          ])
            hash.update(readFileSync('public/' + name))
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: worker.replace('__VERSION__', hash.digest('hex').slice(0, 16)),
          })
        },
      },
    ],
    build: { target: 'es2020' },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
