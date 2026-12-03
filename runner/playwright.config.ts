// End-to-end tests for the runner service. These expect the stack to be up already:
//   docker compose up -d --build --wait && npm run runner:e2e
import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve(import.meta.dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  testDir: './e2e',
  // A real test run happens inside each test, so give it room.
  timeout: 180_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: '../runner-e2e-report' }]] : 'list',
  use: {
    testIdAttribute: 'data-test',
    // Chromium is only used to render the email HTML.
    ...devices['Desktop Chrome'],
  },
});
