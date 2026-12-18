import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Solo se ejecuta lo que viene con la página y no se permite ninguna conexión: así, lo que la persona escribe
 * no puede salir de su navegador. Va en el HTML porque GitHub Pages no deja configurar cabeceras.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const ponerCsp: Plugin = {
  name: 'poner-csp',
  apply: 'build', // en desarrollo, Vite necesita su conexión para recargar los cambios
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
}

export default defineConfig({
  // Rutas relativas: la página funciona igual en la raíz de un dominio o en usuario.github.io/netplanner.
  base: './',
  plugins: [react(), ponerCsp],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
})
