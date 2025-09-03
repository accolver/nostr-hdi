const { defineConfig } = require('vitest/config')

module.exports = defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: ['.claude-collective/**', 'node_modules/**', 'dist/**'],
    // Configure vitest to find dependencies in the .claude-collective subdirectory
    deps: {
      external: ['fs-extra']
    }
  }
})