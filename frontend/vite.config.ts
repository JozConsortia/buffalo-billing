import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // during development the Spring Boot backend runs on 8080
    proxy: { '/api': 'http://localhost:8080' },
  },
  build: {
    // the production build is served by Spring Boot itself
    outDir: '../backend/src/main/resources/static',
    emptyOutDir: true,
  },
})
