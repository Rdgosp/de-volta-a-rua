import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

const coins = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('dvr.save')!).profile.coins as number);

/** Abre a tela de preparação de uma brincadeira e começa a partida. */
const startFromSetup = async (page: Page, gameId: string, variant?: string) => {
  await page.goto('./#/modes');
  await page.getByTestId(`mode-open-${gameId}`).click();
  await expect(page.getByTestId('game-setup')).toBeVisible();
  if (variant) await page.getByTestId(`variant-${variant}`).click();
  await page.getByTestId('start-match').click();
};

const exitViaPause = async (page: Page) => {
  await page.getByTestId('pause').click();
  await page.locator('.pause-overlay:not(.hidden) [data-act=exit], .pause-overlay [data-act=exit]').first().click();
};

test('modos: Pipa e Pula-mula disponíveis; Pião continua "em breve"', async ({ page }) => {
  await page.goto('./#/modes');
  await expect(page.getByTestId('mode-play-kite')).toBeVisible();
  await expect(page.getByTestId('mode-play-leapfrog')).toBeVisible();
  await expect(page.getByTestId('modes-soon')).toContainText(/em breve/i);
});

test('pula-mula: desafio com dicas termina com resultado e paga uma vez só', async ({ page }, info) => {
  test.skip(info.project.name !== 'medio-812x375', 'roda em um tamanho só (é longo)');
  await page.goto('./#/modes');
  const before = await coins(page);
  await page.getByTestId('mode-play-leapfrog').click();
  await expect(page.getByTestId('leapfrog-scene')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const go = page.getByTestId('leapfrog-go');
    await go.waitFor({ timeout: 15_000 }).catch(() => undefined);
    if (!(await go.isVisible())) break;
    await go.click();
    // espera o aviso "PULE!" e toca
    await page.waitForFunction(() => document.querySelector('[data-testid=leapfrog-meter].now') !== null, null, { timeout: 15_000 });
    { const vp = page.viewportSize()!; await page.mouse.click(vp.width / 2, vp.height * 0.45); }
    if (await page.getByTestId('result').isVisible().catch(() => false)) break;
  }
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  const after = await coins(page);
  expect(after).toBeGreaterThanOrEqual(before);
  await page.reload();
  expect(await coins(page)).toBe(after);
});

test('20 entradas e saídas alternando as três brincadeiras: sem erro e sem 3D sobrando', async ({ page }, info) => {
  test.skip(info.project.name !== 'medio-812x375', 'roda em um tamanho só (é longo)');
  test.setTimeout(240_000);
  await page.goto('./');
  const start = await coins(page);
  const games = ['leapfrog', 'kite', 'marbles'];
  for (let i = 0; i < 20; i++) {
    const g = games[i % 3];
    await page.goto('./#/modes');
    await page.getByTestId(`mode-play-${g}`).click();
    await expect(page.getByTestId('pause')).toBeVisible({ timeout: 20_000 });
    // no máximo um canvas de jogo vivo
    expect(await page.locator('canvas:not(.marble-preview)').count()).toBeLessThanOrEqual(2);
    await page.waitForTimeout(300);
    await exitViaPause(page);
    await expect(page.getByTestId('pause')).toHaveCount(0, { timeout: 10_000 });
    expect(await page.locator('canvas:not(.marble-preview)').count()).toBe(0);
    const s = await page.evaluate(() => (window as any).__dvr?.currentSession ?? null);
    expect(s).toBeNull();
  }
  // sair no meio nunca paga
  expect(await coins(page)).toBe(start);
});
