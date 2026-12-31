import { defineConfig, devices } from '@playwright/test';

const web = `http://localhost:${process.env.WEB_PORT ?? 5183}/fivecrowns/`;
const api = process.env.API_PORT ?? 3101;
const shareWeb = process.env.SHARE_WEB_PORT ?? '5283';
const shareApi = process.env.SHARE_API_PORT ?? '3201';

// Real browsers against the built app: `pnpm build && pnpm test:e2e`.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // Only a failing check waits this long. The CI runner can take seconds over one step.
  expect: { timeout: 15_000 },
  // The runner has few cores, and each engine paints in software there.
  workers: process.env.CI ? 2 : 4,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    baseURL: web,
    serviceWorkers: 'block',
  },
  webServer: [
    { command: 'pnpm preview', url: web, reuseExistingServer: true },
    {
      // Always a fresh one: its limits on new tables count across runs.
      command: `cargo run -p five-crowns-server --features fixed-deal -- --port ${api} --admin-addr ""`,
      cwd: '..',
      url: `http://127.0.0.1:${api}/api/meta`,
      timeout: 300_000,
      // Two people who follow the hints play this deal in 58 turns, or 48 under Aunt Janet's
      // Rules. Without it one game in a hundred takes 160.
      env: { RUST_LOG: 'warn', FIXED_DEAL: '90' },
    },
    // A second pair with accounts switched on, for shared replays.
    {
      command: 'pnpm preview --bypass-lock',
      url: `http://localhost:${shareWeb}/fivecrowns/`,
      env: { WEB_PORT: shareWeb, API_PORT: shareApi },
    },
    {
      command: `cargo run -p five-crowns-server --example share-server -- ${shareApi}`,
      cwd: '..',
      url: `http://127.0.0.1:${shareApi}/api/meta`,
      timeout: 300_000,
    },
  ],
  projects: [
    // Steady but slow without a GPU: steps that take Chromium a second take it several.
    {
      name: 'iphone-webkit',
      timeout: 180_000,
      use: { ...devices['iPhone 13'], viewport: { width: 390, height: 660 } },
    },
    { name: 'phone-chromium', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 660 } } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});
