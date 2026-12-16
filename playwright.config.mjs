import {defineConfig, devices} from '@playwright/test';

// Tests pick their target via PARITY_URL (CI and full runs pass the static
// server). Without it they use the dev server on port 4173, which Playwright
// starts itself, or reuses if `npm run dev` is already running.
const DEFAULT_BASE_URL = 'http://127.0.0.1:4173';

export default defineConfig({
  webServer: process.env.PARITY_URL
    ? undefined
    : {command: 'npm run dev', url: DEFAULT_BASE_URL, reuseExistingServer: true, timeout: 120_000},
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // CI also writes a JSON report (per-test durations, used to size timeouts and
  // spot slow or flaky tests); summarise it with scripts/playwright-summary.mjs.
  reporter: process.env.CI
    ? [['list'], ['json', {outputFile: 'test-results/report.json'}]]
    : [['list']],
  use: {
    baseURL: process.env.PARITY_URL ?? DEFAULT_BASE_URL,
    trace: 'retain-on-failure',
    // The launchpad's search-label typing animation
    // (startSearchTyping/runSearchTyping in concepts/app-shell.html) is a
    // JS setTimeout loop, not CSS. The app checks
    // `matchMedia('(prefers-reduced-motion: reduce)')` itself and skips
    // starting the animation when it matches, so every project shares
    // this reduced-motion setting.
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 1440, height: 900},
      },
    },
    {
      name: 'mobile-touch',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 390, height: 844},
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop-dark',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 1440, height: 900},
        // The app's #theme select defaults to "system" and listens for
        // `(prefers-color-scheme: dark)` changes (applyTheme/syncSystemTheme
        // in concepts/app-shell.html) — this is that same existing control,
        // driven through its real media-query input rather than by setting
        // data-theme directly.
        colorScheme: 'dark',
      },
    },
    {
      name: 'desktop-high-contrast-light',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 1440, height: 900},
        colorScheme: 'light',
        // #high-contrast checkbox mirrors `(prefers-contrast: more)` at
        // boot and on change (systemContrastQuery listener) — same
        // existing-control mechanism as dark mode above.
        contrast: 'more',
      },
    },
    {
      name: 'desktop-high-contrast-dark',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 1440, height: 900},
        colorScheme: 'dark',
        contrast: 'more',
      },
    },
    {
      name: 'mobile-rtl',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 390, height: 844},
        isMobile: true,
        hasTouch: true,
        // There is no OS-level media query for text direction, so this
        // project's `rtl: true` is read by tests/support/browser.mjs's
        // `boot()` (via test.info().project.use.rtl) and applied by
        // checking the existing #rtl control, which dispatches the app's
        // real `change` handler (applyLocale('ar')) — never by setting
        // dir="rtl" directly.
        rtl: true,
      },
    },
    {
      // Verifies the app's own `@media (prefers-reduced-motion: reduce)`
      // CSS rules render correctly — distinct from the top-level
      // `reducedMotion: 'reduce'` default (shared by every project above
      // for stabilization), which this project also inherits.
      name: 'desktop-reduced-motion',
      use: {
        ...devices['Desktop Chrome'],
        viewport: {width: 1440, height: 900},
      },
    },
  ],
});
