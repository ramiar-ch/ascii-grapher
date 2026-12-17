import { env, platform } from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/ascii-grapher/';
const linuxCI = !!env.CI && platform === 'linux';

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!env.CI,
  // Concurrent WebKit profiles on macOS can misdirect pointer events.
  workers: platform === 'darwin' ? 1 : env.CI ? 2 : undefined,
  reporter: [['dot'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build -- --mode test && npm run preview -- --mode test --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
  snapshotPathTemplate: '{testDir}/snapshots/{projectName}/{arg}{ext}',
  updateSnapshots: 'none',
  projects: [
    {
      name: 'chromium',
      use: devices['Desktop Chrome'],
      testMatch: linuxCI ? ['**/*.spec.ts', '**/*.visual.ts'] : '**/*.spec.ts',
    },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'iphone', use: devices['iPhone 15'] },
    { name: 'pixel', use: devices['Pixel 7'] },
  ],
});
