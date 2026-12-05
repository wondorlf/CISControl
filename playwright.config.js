import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://127.0.0.1:4170',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npm run build:pages && node server/index.js',
      url: 'http://127.0.0.1:4170/api/salud',
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
      env: {
        PORT: '4170',
        HOST: '0.0.0.0',
      },
    },
  ],
  timeout: 60000,
  expect: {
    timeout: 10000,
  },
});