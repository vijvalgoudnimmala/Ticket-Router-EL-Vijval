import { defineConfig } from 'vite'

export default defineConfig({
  // keep your existing plugins here (e.g., plugins: [react()])
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true
  }
})
