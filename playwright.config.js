import { defineConfig, devices } from '@playwright/test';

const camera = { launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, permissions: ['camera'] };

export default defineConfig({
  testDir: 'test',
  testMatch: '*.spec.js',
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:4180', locale: 'en-GB' },
  webServer: { command: 'node test/serve.mjs', url: 'http://localhost:4180', reuseExistingServer: true },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], ...camera } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...camera } },
  ],
});
