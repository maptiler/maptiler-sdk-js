import { defineConfig, devices } from '@playwright/test';
import packagejson from './package.json' assert { type: 'json' };
/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: 'e2e',
  // testMatch: '**/*.test.ts',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  tsconfig: './e2e/tsconfig.json',

  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    // baseURL: 'http://127.0.0.1:3000',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
    launchOptions: {
      env: {
        __MT_SDK_VERSION__: packagejson.version,
        __MT_NODE_ENV__: process.env.NODE_ENV,
      }
    }
  },
  snapshotDir: './e2e/snapshots',
  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], },
      
    },

    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },

    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /*
   * Starts the e2e server and waits for it before running any test. Its
   * TypeScript check can take minutes on CI, and tests started before the
   * server is up fail with ERR_CONNECTION_REFUSED. Locally, a server already
   * running (`npm run e2e:serve`) is reused.
   */
  webServer: {
    command: 'npx tsc --project ./e2e && npx vite -c vite.config-e2e.ts --port 5173 --strictPort',
    // a fixture page: the e2e root has no index.html, so `/` is a 404, which Playwright never counts as up
    url: 'http://localhost:5173/mapLoad.html',
    env: { NODE_ENV: process.env.CI ? 'production' : 'development' },
    reuseExistingServer: !process.env.CI,
    timeout: 5 * 60 * 1000,
    stdout: 'pipe',
  },
});
