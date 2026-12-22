import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';
// Unit tests only; the browser tests (*.spec.ts) run with Playwright.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts','tests/**/*.test.tsx'] },
  // 'server-only' stops server code from being bundled into the browser; in tests there is no browser, so it's a no-op.
  resolve: { alias: { 'server-only': fileURLToPath(new URL('./tests/empty.ts', import.meta.url)), '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
