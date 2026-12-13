import { defineConfig } from '@playwright/test';

// The render comparison: a browser, a local server and 162 small renders. It is
// not part of `pnpm test` (it reads tiles from the network on its first run); run
// it with `pnpm test:render`.
export default defineConfig({
  testDir: 'tests/render',
  testMatch: '*.spec.mjs',
  timeout: 180_000,
  workers: 1,
  reporter: 'list',
});
