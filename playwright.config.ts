import { defineConfig } from '@playwright/test';

// LEARN (lesson 13): smoke tests open the built site in a real browser and check the pages people
// actually visit. CI runs them on every push, before anything reaches Netlify.
export default defineConfig({
  testDir: 'tests',
  testMatch: /.*\.spec\.ts/,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:3100', launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {} },
  webServer: { command: 'npx next start -p 3100', url: 'http://localhost:3100', reuseExistingServer: true, timeout: 120_000 },
});
