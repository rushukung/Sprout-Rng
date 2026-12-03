import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
export default defineConfig({
  base: '/Sprout-Rng/',
  // keep your existing plugins below
})
