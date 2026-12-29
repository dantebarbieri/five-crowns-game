import { defineConfig, devices } from '@playwright/test';

// Real browsers against the built app: `pnpm build && pnpm test:e2e`.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // The runner has few cores, and each engine paints in software there.
  workers: process.env.CI ? 2 : 4,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    baseURL: 'http://localhost:5183',
    serviceWorkers: 'block',
  },
  webServer: [
    { command: 'pnpm preview', url: 'http://localhost:5183', reuseExistingServer: true },
    {
      // Always a fresh one: its limits on new tables count across runs.
      command: 'cargo run -p five-crowns-server -- --port 3101 --admin-addr ""',
      cwd: '..',
      url: 'http://127.0.0.1:3101/api/meta',
      timeout: 300_000,
      env: { RUST_LOG: 'warn' },
    },
  ],
  projects: [
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 660 } } },
    { name: 'phone-chromium', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 660 } } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});
