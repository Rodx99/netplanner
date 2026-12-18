import { defineConfig, devices } from '@playwright/test'

const PUERTO = 4173
// BASE_URL=http://localhost:3000 prueba una copia ya levantada (por ejemplo, el Docker) en vez de compilar.
const BASE_URL = process.env.BASE_URL

/** Prueba la página ya compilada, que es la que se publica: incluye la CSP y las rutas relativas. */
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: BASE_URL || `http://localhost:${PUERTO}`,
    locale: 'es-BO',
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'retain-on-failure',
    // CHROMIUM=/ruta/a/chrome usa uno ya instalado en vez del que descarga Playwright.
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
  },
  projects: [
    { name: 'computadora', use: devices['Desktop Chrome'] },
    { name: 'celular', use: devices['Pixel 7'] },
  ],
  webServer: BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run preview -- --port ${PUERTO} --strictPort`,
        port: PUERTO,
        reuseExistingServer: !process.env.CI,
      },
})
