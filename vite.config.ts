import { defineConfig } from 'vite'

// Relative paths, so the site works under https://<user>.github.io/<repository>/
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
} as object)
