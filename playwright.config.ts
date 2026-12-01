import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// Load .env if present (Node's built-in loader, no dotenv dependency needed).
// Every value has a sensible default, so the suite also runs with no .env at all.
const envFile = path.resolve(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const PORT = process.env.PORT ?? '3000';
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;
const STANDARD_USER_STATE = '.auth/standard_user.json';
// Only start the site ourselves when testing against this machine. When BASE_URL points
// somewhere else (e.g. http://sprout-shop:3000 in docker compose), that server is already running.
const IS_LOCAL_TARGET = ['localhost', '127.0.0.1'].includes(new URL(BASE_URL).hostname);

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  // In CI each shard writes a "blob" (raw results) that the merge job combines into one HTML
  // report. Locally we still get the normal HTML report straight away.
  reporter: process.env.CI
    ? [['list'], ['blob']]
    : [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: BASE_URL,
    // Sprout Shop uses data-test (like SauceDemo), so page.getByTestId() targets it.
    testIdAttribute: 'data-test',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    // Logs in once and saves the session (cookie + cart storage) for the other projects.
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: STANDARD_USER_STATE },
      dependencies: ['setup'],
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], storageState: STANDARD_USER_STATE },
      dependencies: ['setup'],
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], storageState: STANDARD_USER_STATE },
      dependencies: ['setup'],
    },
  ],

  // Starts the local site automatically; reuses it if you already ran `npm start`.
  webServer: IS_LOCAL_TARGET
    ? {
        command: 'node server.js',
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        env: { PORT },
      }
    : undefined,
});
