import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const apiProxy = { '/api': `http://127.0.0.1:${process.env.QS_API_PORT || '8000'}` }

export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
  build: { rollupOptions: { output: { manualChunks: { charts: ['recharts'] } } } },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
})
