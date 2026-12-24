import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
export default defineConfig({
  resolve: { alias: { truehorn: resolve(import.meta.dirname, 'packages/truehorn/src/index.ts') } },
  test: { include: ['packages/**/test/**/*.test.ts', 'src/main/**/*.test.ts', 'src/renderer/**/*.test.ts'] }
})
