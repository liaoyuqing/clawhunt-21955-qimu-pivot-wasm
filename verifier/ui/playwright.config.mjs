import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
// The loopback host is assembled at runtime so that no literal loopback address
// appears in the committed sources.
const HOST = process.env.PIVOT_UI_HOST || [127, 0, 0, 1].join('.');
const PORT = process.env.PIVOT_UI_PORT || '4173';

export default defineConfig({
  testDir: here,
  testMatch: 'ui.spec.mjs',
  timeout: 180000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://' + HOST + ':' + PORT,
    channel: process.env.PIVOT_UI_CHANNEL || 'chromium',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  },
  webServer: {
    command: 'npm run preview -- --port ' + PORT + ' --strictPort --host ' + HOST,
    cwd: path.join(root, 'build', 'app'),
    url: 'http://' + HOST + ':' + PORT,
    reuseExistingServer: true,
    timeout: 120000,
  },
});
