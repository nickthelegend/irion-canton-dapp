import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Irion on Canton — dev/preview both pinned to port 3015 per the brief.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3015,
    strictPort: true,
  },
  preview: {
    port: 3015,
    strictPort: true,
  },
})
