import { defineConfig, devices } from '@playwright/test'

const executablePath = process.env.CHROME_PATH
const port = Number(process.env.WEB_TEST_PORT || 4189)
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { ...devices['Desktop Chrome'], baseURL, launchOptions: {executablePath} },
  webServer: {command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort`, url:baseURL, reuseExistingServer: false},
})
