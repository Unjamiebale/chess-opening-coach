import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Writes dist/sw.js, which caches every built file so the site works offline. */
function offlineCache(): Plugin {
  return {
    name: 'offline-cache',
    apply: 'build',
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const path = join(dir, name)
          if (statSync(path).isDirectory()) walk(path)
          else files.push(relative('dist', path).split(sep).join('/'))
        }
      }
      walk('dist')
      const cached = files.filter((f) => f !== 'sw.js').sort()
      const hash = createHash('sha256')
      for (const file of cached) hash.update(file).update(readFileSync(join('dist', file)))
      const script = readFileSync('scripts/sw-template.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(cached.map((f) => `./${f}`)))
      writeFileSync(join('dist', 'sw.js'), script)
    },
  }
}

// Relative paths, so the site works under https://<user>.github.io/<repository>/
export default defineConfig({
  base: './',
  plugins: [offlineCache()],
  test: { include: ['tests/**/*.test.ts'] },
} as object)
