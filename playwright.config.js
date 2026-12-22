// playwright.config.js — MomenPix UI Tests
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  timeout: 30000,
  retries: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/ui-results.json' }]],
  use: {
    baseURL: process.env.MP_BASE_URL || 'http://127.0.0.1:8765/',
    headless: true,
    serviceWorkers: 'block',
    launchOptions: process.env.MP_CHROME_PATH ? { executablePath: process.env.MP_CHROME_PATH, args: ['--no-sandbox'] } : undefined,
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: process.env.MP_BASE_URL ? undefined : {
    command: 'python3 -m http.server 8765 --bind 127.0.0.1',
    url: 'http://127.0.0.1:8765/',
    reuseExistingServer: true,
    timeout: 30000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile',   use: { ...devices['Pixel 5'] } },
  ],
});
