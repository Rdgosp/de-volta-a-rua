import { test, expect } from '@playwright/test';
const URL = 'https://rdgosp.github.io/de-volta-a-rua/';
const URL_V02 = `${URL}v02/`;

test('URL pública: home, SW, offline, partida', async ({ page, context }) => {
  await page.goto(URL);
  await expect(page.getByTestId('coins')).toHaveText('250');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('coins')).toHaveText('250');
  await page.getByRole('button', { name: /JOGAR/ }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.screenshot({ path: 'e2e-live/offline-partida.png' });
});

test('URL de teste /v02/: 3D, save separado, offline', async ({ page, context }) => {
  // Progresso na estável primeiro: a versão de teste deve copiar sem alterar.
  await page.goto(URL);
  await expect(page.getByTestId('coins')).toHaveText('250');
  const stableBefore = await page.evaluate(() => localStorage.getItem('dvr.save'));
  await page.goto(URL_V02);
  await expect(page).toHaveTitle(/3D \(teste\)/);
  await expect(page.getByTestId('coins')).toHaveText('250');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toContain('dvr.x.save');
  await page.getByRole('button', { name: /JOGAR/ }).click();
  await expect(page.getByTestId('pov-canvas')).toBeVisible({ timeout: 20000 });
  // Volta e deixa o 3D em cache; depois offline.
  await page.goto(URL_V02);
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: /JOGAR/ }).click();
  await expect(page.getByTestId('pov-canvas')).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: 'e2e-live/offline-partida-v02.png' });
  await context.setOffline(false);
  await page.goto(URL);
  expect(await page.evaluate(() => localStorage.getItem('dvr.save'))).toBe(stableBefore);
});
