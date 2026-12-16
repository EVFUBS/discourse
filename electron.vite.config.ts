import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        // The speech worker is its own entry, because it runs in a separate process.
        input: { index: 'src/main/index.ts', worker: 'src/main/worker.ts' }
      }
    }
  },
  preload: {},
  renderer: {
    plugins: [react(), tailwindcss()]
  }
})
