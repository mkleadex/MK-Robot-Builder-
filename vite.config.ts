import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite = the tool that runs the site on your computer (npm run dev)
// and builds the final files for Netlify (npm run build).
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
