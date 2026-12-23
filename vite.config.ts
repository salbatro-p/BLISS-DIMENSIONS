import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// worldtest fixtures (sea/gate teleports) must NEVER ship in a
// release/APK build (audit S3-1): building with VITE_WORLDTEST=1
// requires the explicit MU_E2E=1 marker that only the Playwright
// webServer command sets.
if (process.env.VITE_WORLDTEST === '1'
  && process.env.MU_E2E !== '1') {
  throw new Error(
    'VITE_WORLDTEST=1 build refused: set MU_E2E=1 for QA builds only; '
    + 'worldtest must never reach a release/APK artifact.')
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
})
