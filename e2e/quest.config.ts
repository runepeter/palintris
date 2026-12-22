import { defineConfig } from '@playwright/test';
import release from './release.config';

const [chromium] = release.projects ?? [];

/** Prøver det ferdige VR-bygget, der emulatoren og testkroken ikke finnes. */
export default defineConfig({
  ...release,
  testDir: './quest-production',
  outputDir: './quest-production/test-results',
  use: { ...release.use, viewport: { width: 1280, height: 720 }, baseURL: 'http://127.0.0.1:5181' },
  projects: chromium === undefined ? [] : [chromium],
  webServer: { command: 'npm run preview:quest', url: 'http://127.0.0.1:5181', reuseExistingServer: false },
});
