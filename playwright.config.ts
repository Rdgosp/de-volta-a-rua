import { defineConfig } from '@playwright/test';

/**
 * Testes de interface em celular DEITADO (Chromium com toque), desde a v0.4.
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
    { name: 'pequeno-568x320', use: phone(568, 320) },
    { name: 'medio-812x375', use: phone(812, 375) },
    { name: 'grande-932x430', use: phone(932, 430) },
  ],
  webServer: {
    command: 'npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
