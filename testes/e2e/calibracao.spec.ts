import { type Page } from '@playwright/test';
import { abrirDeMais, botao, elementos, expect, guardado, quando, terminar, test, tocar } from './apoio.ts';
import { png } from './foto.ts';

async function enviarPlanta(page: Page): Promise<void> {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Local interno').click();
  await page.getByLabel('Foto ou planta').setInputFiles({ name: 'planta.png', mimeType: 'image/png', buffer: png(800, 600) });
  await expect(page.locator('.mesa')).toBeVisible();
}

test('calibrar a planta: dois pontos e a distância real dão a escala', async ({ page }) => {
  await enviarPlanta(page);
  const [antes] = await elementos(page, 'imagem');
  await botao(page, 'Marcar dois pontos').click();
  await tocar(page, antes!.x - antes!.largura * 0.4, antes!.y);
  await tocar(page, antes!.x + antes!.largura * 0.4, antes!.y);
  const campo = page.getByLabel('Distância real entre os dois pontos');
  await campo.fill('12,00');
  await campo.press('Enter');
  // 80% da largura da imagem são 12 m: a imagem inteira tem 15 m.
  await quando(async () => (await elementos(page, 'imagem'))[0]!.largura).toBeCloseTo(15, 0);
  const [depois] = await elementos(page, 'imagem');
  expect(depois!.largura / depois!.altura).toBeCloseTo(antes!.largura / antes!.altura, 6);
  const [cota] = await elementos(page, 'cota');
  expect(cota!.medida).toEqual({ tipo: 'aferida', valor: 12, casas: 2 });
  expect(Math.hypot(cota!.b.x - cota!.a.x, cota!.b.y - cota!.a.y)).toBeCloseTo(12, 9);
  expect((await guardado(page)).emEscala).toBe(true);
  await terminar(page);
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui em escala.')).toBeVisible();
});

test('foto em perspectiva não é calibrada: continua sem escala', async ({ page }) => {
  await enviarPlanta(page);
  await botao(page, 'Foto em perspectiva, sem escala').click();
  await quando(async () => (await elementos(page, 'imagem'))[0]!.perspectiva).toBe(true);
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui sem escala.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Marcar dois pontos/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
});
