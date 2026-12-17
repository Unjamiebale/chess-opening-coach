import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // GitHub's machines are slower; retry once there and keep a trace of any failure.
  retries: process.env.CI ? 1 : 0,
  use: {
    trace: 'retain-on-failure',
    baseURL: 'http://localhost:4173/',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/' },
})
