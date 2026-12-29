import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5179',
    launchOptions: { executablePath: process.env.CHROME_PATH },
    reducedMotion: 'reduce',
  },
  webServer: [
    {
      command: 'uv run --locked python -m tests.browser_server',
      cwd: '../backend',
      gracefulShutdown: { signal: 'SIGTERM', timeout: 2500 },
      url: 'http://127.0.0.1:8019/api/health',
      env: { UV_CACHE_DIR: '.uv-cache' },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5179',
      url: 'http://127.0.0.1:5179',
      env: {
        VAYAM_PROXY: 'http://127.0.0.1:8019',
        VITE_API_BASE: '/api',
        VITE_SUPABASE_URL: 'https://auth.invalid',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      },
    },
  ],
})
