import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

/** The online tests also start the game server (server/) when its packages are installed. */
export const ONLINE_SERVER_INSTALLED = existsSync('server/node_modules/.bin/wrangler')

export default defineConfig({
  testDir: 'e2e',
  // GitHub's machines are slower; retry once there and keep a trace of any failure.
  retries: process.env.CI ? 1 : 0,
  use: {
    trace: 'retain-on-failure',
    baseURL: 'http://localhost:4173/',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: [
    { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/' },
    ...(ONLINE_SERVER_INSTALLED
      ? [{
          command: 'npm --prefix server run dev -- --port 8787 --ip 127.0.0.1',
          url: 'http://127.0.0.1:8787/',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { WRANGLER_SEND_METRICS: 'false' },
        }]
      : []),
  ],
})
