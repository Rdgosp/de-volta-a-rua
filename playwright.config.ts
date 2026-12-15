import { defineConfig } from '@playwright/test';

/**
 * Testes de interface em telas de celular (Chromium com toque).
 * Usa um build próprio (dist-e2e) servido pelo vite preview.
 */
const phone = (w: number, h: number) => ({
  browserName: 'chromium' as const,
  viewport: { width: w, height: h },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'pt-BR',
});

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4174/', trace: 'retain-on-failure' },
  projects: [
    { name: 'pequeno-320x568', use: phone(320, 568) },
    { name: 'medio-375x812', use: phone(375, 812) },
    { name: 'grande-430x932', use: phone(430, 932) },
  ],
  webServer: {
    command: 'npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
