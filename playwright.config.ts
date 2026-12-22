import { defineConfig, devices } from '@playwright/test';

const ci = process.env.CI !== undefined;
// Egen port uten gjenbruk: på 3000 kan et annet lokalt prosjekt svare i stedet for spillet.
const baseURL = 'http://127.0.0.1:4174';

export default defineConfig({
  testDir: 'e2e',
  testIgnore: ['**/production/**', '**/quest-production/**'],
  // CI-maskinene tegner Phaser i programvare; parallelle nettlesere sulter hverandre.
  ...(ci ? { workers: 1 } : {}),
  timeout: ci ? 180_000 : 60_000,
  expect: { timeout: ci ? 20_000 : 5_000 },
  forbidOnly: ci,
  // devices['iPhone 12'] sets defaultBrowserType 'webkit'; only chromium is installed, so pin it explicitly.
  use: { ...devices['iPhone 12'], defaultBrowserType: 'chromium', viewport: { width: 390, height: 844 }, baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort --no-open', url: baseURL, reuseExistingServer: false, timeout: 60_000 },
});
