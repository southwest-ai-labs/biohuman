import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
const PORT=process.env.E2E_PORT??'4327';
const PY = process.platform === 'win32' ? 'python' : 'python3';
export default defineConfig({
  testDir:'./tests/e2e', timeout:60_000, reporter:[['list']],
  use:{baseURL:`http://127.0.0.1:${PORT}`,browserName:'chromium',headless:true,launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync('/run/current-system/sw/bin/chromium')?'/run/current-system/sw/bin/chromium':undefined)}},
  webServer:{command:`${PY} -m http.server ${PORT} --bind 127.0.0.1 --directory dist/client`,url:`http://127.0.0.1:${PORT}`,reuseExistingServer:false,timeout:120_000}
});
