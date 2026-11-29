import { defineConfig, devices } from '@playwright/test';

// Browser flow tests: the built app in a headless Chromium with a phone-sized
// screen, using the in-memory storage (a browser has no SQLite plugin), so every
// test starts from a clean app. `npm run e2e` builds the app and serves it.
declare const process: { env: Record<string, string | undefined> };

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Pixel 7'],
    locale: 'en-GB',
    trace: 'retain-on-failure',
    // Lets a machine that already has Chromium installed elsewhere use it.
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // The app's server address is set at build time; tests point it at the mock.
    env: { VITE_SYNC_SERVER: 'https://sync.test' },
  },
});
