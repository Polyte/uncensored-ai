import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: './index.html',
      },
      // Externalize monaco-editor and its CSS
      external: ['monaco-editor', 'monaco-editor/css/monaco.css'],
    },
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
})
