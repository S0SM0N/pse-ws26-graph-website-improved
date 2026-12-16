import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; set BASE_PATH there (see .github/workflows/pages.yml).
  base: process.env.BASE_PATH ?? '/',
  plugins: [svelte()],
  worker: {
    // The graph worker imports ES-module builds of the Emscripten glue code.
    format: 'es',
  },
  build: {
    // three.js (~800 kB) is in the main chunk, plotly (~4.6 MB) is loaded lazily on the plot tab.
    chunkSizeWarningLimit: 5000,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
