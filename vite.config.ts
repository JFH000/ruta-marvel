import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base: './' permite servir el build desde cualquier carpeta (GitHub Pages, Netlify, un USB...).
export default defineConfig({
  base: './',
  plugins: [vue()],
  // elkjs ocupa ~1,4 MB en su propio chunk (se carga con import dinámico).
  build: { chunkSizeWarningLimit: 1600 },
})
