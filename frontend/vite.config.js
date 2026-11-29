import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const API = process.env.NODRA_API || 'http://127.0.0.1:8000'

// Dev: the React app runs on :5173 and proxies /api + /sanctum to Laravel, so the
// browser sees ONE origin (Sanctum session cookie works, also from phones on the LAN).
// Build: output goes into Laravel's public/spa, served by SpaController with SEO meta.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/spa/' : '/',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: API, changeOrigin: false },
      '/sanctum': { target: API, changeOrigin: false },
      '/uploads': { target: API, changeOrigin: false }, // product images live in backend/public/uploads
      '/payments': { target: API, changeOrigin: false }, // Paymob return + the local test payment page
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        quietDeps: true,
        // Bootstrap 5.3 still uses @import and global functions
        silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'mixed-decls', 'if-function'],
      },
    },
  },
  build: {
    outDir: '../backend/public/spa',
    emptyOutDir: true,
  },
}))
