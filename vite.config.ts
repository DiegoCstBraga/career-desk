import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  base: '/career-desk/',
  plugins: [react()],
  resolve: {
    alias: {
      'blake3-wasm/browser.js': fileURLToPath(new URL('./blake3-disabled.js', import.meta.url)),
    },
    dedupe: ['@siglum/filesystem'],
  },
  define: { global: 'globalThis' },
  build: { target: 'esnext' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
