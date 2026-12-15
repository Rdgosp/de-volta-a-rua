import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  use: { ...devices['Pixel 7'], browserName: 'chromium', locale: 'pt-BR' },
});
