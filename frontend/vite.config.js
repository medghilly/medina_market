import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En développement, les appels à /api sont relayés vers l'API Django :
// pas de CORS à gérer côté backend.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
