const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e', fullyParallel: true,
  forbidOnly: Boolean(process.env.CI), retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'chromium-tablet', use: { ...devices['iPad (gen 7)'], defaultBrowserType: 'chromium' } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' } }
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : { command: 'python3 -m http.server 4173', url: 'http://127.0.0.1:4173/member.html', reuseExistingServer: !process.env.CI, timeout: 15000 }
});
