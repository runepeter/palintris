import { defineConfig } from '@playwright/test';
import release from './release.config';

// 5181 kan være opptatt av en prøve på brillene.
const port = process.env['QUEST_PORT'] ?? '5181';
const [chromium] = release.projects ?? [];

/** Prøver det ferdige VR-bygget, der emulatoren og testkroken ikke finnes. */
export default defineConfig({
  ...release,
  testDir: './quest-production',
  outputDir: './quest-production/test-results',
  use: { ...release.use, viewport: { width: 1280, height: 720 }, baseURL: `http://127.0.0.1:${port}` },
  projects: chromium === undefined ? [] : [chromium],
  webServer: { command: `npm run preview:quest -- --port ${port}`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false },
});
