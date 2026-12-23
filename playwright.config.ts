import { defineConfig } from '@playwright/test';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * E2E at phone viewport 360x800 against the production preview build.
 * Uses the locally installed Chromium when present (CI installs its own
 * via `npx playwright install --with-deps chromium`).
 */
const localChromium = join(
  homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome');

export default defineConfig({
  testDir: './e2e',
  timeout: 300_000, // SwiftShader GLB-load wave is slow headless
  fullyParallel: false,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 360, height: 800 },
    launchOptions: {
      ...(process.env.CI ? {} : { executablePath: localChromium }),
      // Headless WebGL via SwiftShader so the 3D world test can render.
      args: ['--use-gl=angle', '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'MU_E2E=1 VITE_WORLDTEST=1 npm run build && npx vite preview --port 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
