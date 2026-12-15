import { test, expect } from '@playwright/test';
const URL = 'https://rdgosp.github.io/de-volta-a-rua/';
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
