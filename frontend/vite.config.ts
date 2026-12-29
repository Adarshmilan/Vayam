import { defineConfig, transformWithEsbuild } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const proxy = { '/api': process.env.VAYAM_PROXY || 'http://127.0.0.1:8000' }
export default defineConfig({
  // The SDK logs signed WebSocket URLs and raw messages. Keep them out of dev and release logs.
  optimizeDeps: { exclude: ['@sarvam/voice-agents-sdk/browser'] },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'private-voice-logs',
      transform(code, id) {
        const file = id.split('?')[0]
        if (file.includes('/@sarvam/voice-agents-sdk/dist/') && file.endsWith('.js'))
          return transformWithEsbuild(code, file, { loader: 'js', drop: ['console'] })
      },
    },
  ],
  server: { proxy, strictPort: true },
  preview: { proxy },
})
