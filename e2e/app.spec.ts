import { expect, test, type Page } from '@playwright/test';

const noHorizontalScroll = async (page: Page) => {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw).toBeLessThanOrEqual(iw);
};

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('início: logo, saldo inicial, JOGAR e modos futuros marcados como "em breve"', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('coins')).toContainText('250');
  await expect(page.getByTestId('play')).toBeVisible();
  await expect(page.getByText('Multiplayer')).toBeVisible();
  await expect(page.getByText('em breve').first()).toBeVisible();
  await noHorizontalScroll(page);
  // JOGAR inteiro visível sem rolar
  const box = await page.getByTestId('play').boundingBox();
  const vh = page.viewportSize()!.height;
  expect(box!.y + box!.height).toBeLessThanOrEqual(vh);
});

test('primeira vez: 1 toque em JOGAR abre a partida guiada e o tiro funciona', async ({ page }) => {
  await page.goto('./?debug=1');
  await page.getByTestId('play').click();
  await expect(page).toHaveURL(/#\/match/);
  await expect(page.getByTestId('match')).toBeVisible();
  await page.getByTestId('coach-ok').click();
  await noHorizontalScroll(page);

  // Puxa a bolinha para trás (estilingue) e solta.
  const pos = await page.evaluate(() => {
    const s = (window as any).__dvr.session;
    const sh = s.match.shooter;
    const p = s.renderer.toScreenPoint(sh.x, sh.y);
    const r = s.renderer.canvas.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  });
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(pos.x, pos.y + i * 12);
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => (window as any).__dvr.session.match.phase), { timeout: 3000 })
    .not.toBe('aiming');
});

test('fim de partida paga uma vez só, mesmo recarregando', async ({ page }) => {
  await page.goto('./?debug=1');
  await page.getByTestId('play').click();
  await page.getByTestId('coach-ok').click();
  await page.evaluate(() => (window as any).__dvr.session.finishNow('win'));
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-title')).toContainText(/ganhou/i);
  await expect(page.getByTestId('reward-coins')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dvr.save')!).profile.coins);
  expect(saved).toBeGreaterThan(250);
  await page.reload();
  await expect(page.getByTestId('result')).toBeVisible();
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('dvr.save')!).profile.coins);
  expect(again).toBe(saved);
  await expect(page.getByTestId('play-again')).toBeVisible();
  await expect(page.getByTestId('go-upgrade')).toBeVisible();
  await expect(page.getByTestId('go-home')).toBeVisible();
});

test('loja: comprar Olho de gato desconta e equipa', async ({ page }) => {
  await page.goto('./#/shop');
  await expect(page.getByTestId('shop')).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByTestId('item-marble-cateye').click();
  await expect(page.getByTestId('item-detail')).toBeVisible();
  await page.getByTestId('buy').click();
  // diálogo de confirmação
  await page.getByRole('button', { name: /comprar/i }).last().click();
  await expect(page.getByTestId('equip').or(page.getByText(/equipada/i).first())).toBeVisible();
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('dvr.save')!).profile);
  expect(p.coins).toBeLessThan(250);
  expect(p.inventory.map((i: any) => i.itemId)).toContain('marble-cateye');
});

test('configurações: mostra versão, áudio e aviso de progresso no aparelho', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('version')).toContainText(/0\.1/);
  await expect(page.getByText('Efeitos sonoros')).toBeVisible();
  await expect(page.getByTestId('device-notice')).toBeVisible();
  await noHorizontalScroll(page);
});

test('escolha de regras e dificuldade antes da partida', async ({ page }) => {
  await page.goto('./');
  // marca o tutorial como feito para ir à tela de escolha
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('dvr.save')!);
    s.profile.tutorialDone = { marbles: true };
    localStorage.setItem('dvr.save', JSON.stringify(s));
  });
  await page.reload();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('play-setup')).toBeVisible();
  await expect(page.getByText('Triângulo Arcade')).toBeVisible();
  await expect(page.getByText('Difícil')).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByTestId('start-match').click();
  await expect(page.getByTestId('match')).toBeVisible();
  await expect(page.getByTestId('clock')).toContainText('2:00');
});

test('PWA: manifesto, service worker e abertura sem internet', async ({ page, context }) => {
  await page.goto('./');
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]')!.getAttribute('href')!;
    return (await fetch(href)).json();
  });
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  await page.reload(); // passa a ser controlada pelo SW
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.getByTestId('open-shop').click();
  await expect(page.getByTestId('shop')).toBeVisible();
  await context.setOffline(false);
});
