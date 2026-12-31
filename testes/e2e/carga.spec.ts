// Internet ruim: um arquivo do site não chega. O `test` de apoio.ts não serve aqui, porque acusa todo arquivo que falha.
import { expect, test } from '@playwright/test';
import { criarQuarto } from './apoio.ts';

test.use({ serviceWorkers: 'block' });

test('letra que não chega não impede o site de abrir', async ({ page }) => {
  await page.route(/\.woff2?$/, (r) => r.abort());
  await criarQuarto(page);
  await expect(page.locator('.mesa')).toBeVisible();
});

test('folha de estilo que falha é pedida de novo', async ({ page }) => {
  let falhas = 2;
  await page.route(/\.css$/, (r) => (falhas-- > 0 ? r.abort() : r.continue()));
  await criarQuarto(page);
  await expect(page.locator('.mesa')).toBeVisible();
  expect(falhas).toBeLessThan(0);
});

test('quando o arquivo não chega mesmo, a página diz o que fazer', async ({ page }) => {
  await page.route(/\.css$/, (r) => r.abort());
  await page.goto('/');
  await expect(page.getByText('O site não carregou inteiro.')).toBeVisible({ timeout: 10_000 });
  await page.unroute(/\.css$/);

  await page.route(/assets\/index.*\.js$/, (r) => r.abort());
  await page.goto('/');
  const aviso = () => page.locator('.abrindo').evaluate((e) => getComputedStyle(e, '::after').opacity);
  expect(await aviso()).toBe('0');
  await expect.poll(aviso, { timeout: 10_000 }).toBe('1');
});
