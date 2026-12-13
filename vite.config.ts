import { defineConfig } from 'vite-plus';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/render/**'],
  },
  pack: {
    entry: ['src/index.ts', 'src/maplibre.ts'],
    format: ['esm'],
    platform: 'neutral',
    sourcemap: true,
    dts: {
      tsconfig: './tsconfig.json',
    },
    // MapLibre is the caller's copy: a second one would fork the runtime state
    // (house rule on duplicate framework copies). Only its types are read here.
    deps: {
      neverBundle: ['maplibre-gl'],
    },
  },
  lint: {
    plugins: ['typescript', 'import'],
    ignorePatterns: [
      'dist',
      'node_modules',
      'coverage',
      '*.config.ts',
      'tests/render',
      'test-results',
      'playwright-report',
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      'no-console': ['error', { allow: ['error'] }],
      'no-debugger': 'error',
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-unused-vars': 'error',
      'typescript/no-floating-promises': 'error',
      'import/no-cycle': 'error',
      'import/no-duplicates': 'error',
    },
  },
  fmt: {
    printWidth: 80,
    semi: true,
    singleQuote: true,
    tabWidth: 2,
    trailingComma: 'all',
    bracketSpacing: true,
    arrowParens: 'always',
    endOfLine: 'lf',
    ignorePatterns: [
      'dist',
      'node_modules',
      'coverage',
      'pnpm-lock.yaml',
      'CHANGELOG.md',
      'dist/*.json',
      'test-results',
      'playwright-report',
    ],
  },
});
