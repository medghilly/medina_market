import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En développement, les appels à /api sont relayés vers l'API FastAPI, qui
// sert ses routes à la racine (/api/produits → http://localhost:8000/produits) :
// pas de CORS à gérer côté backend.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (chemin) => chemin.replace(/^\/api/, ''),
      },
    },
  },
})
