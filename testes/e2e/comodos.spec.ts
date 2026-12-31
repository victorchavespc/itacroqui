import { type Page } from '@playwright/test';
import { abrirDeMais, arrastar, botao, criarQuarto, editar, elementos, expect, guardado, lugar, noCelular, quando, terminar, test, tocar } from './apoio.ts';

async function juntarBanheiro(page: Page, medido: boolean): Promise<void> {
  await abrirDeMais(page, 'Cômodo ou via');
  await botao(page, 'Banheiro').click();
  if (medido) {
    await page.getByLabel('Largura').fill('2,40');
    await page.getByLabel('Comprimento').fill('1,80');
  }
  await botao(page, medido ? 'Colocar ao lado' : 'Não medi, fazer sem escala').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'parede')).length).toBe(8);
}

const tamanhos = async (page: Page) => (await elementos(page, 'parede')).map((w) => Number(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y).toFixed(3)));

test('corrigir a medida do primeiro cômodo leva o segundo junto', async ({ page }) => {
  await criarQuarto(page);
  await juntarBanheiro(page, true);
  await tocar(page, 1, -0.07);
  await editar(page);
  const campo = page.getByLabel('Medida interna, de canto a canto');
  await campo.fill('5,10');
  await campo.press('Enter');
  await terminar(page);
  await quando(() => tamanhos(page)).toEqual([5.1, 3.15, 5.1, 3.15, 2.4, 1.8, 2.4, 1.8]);
  expect((await elementos(page, 'parede'))[4]!.a.x).toBeCloseTo(5.25, 9);
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui em escala.')).toBeVisible();
});

test('segundo cômodo sem medidas tira a escala; com as medidas, ela volta', async ({ page }) => {
  await criarQuarto(page);
  await juntarBanheiro(page, false);
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
  await botao(page, 'Ver o que falta para ter escala').click();
  await expect(page.getByText('Falta a largura de um cômodo.')).toBeVisible();
  for (const medida of ['1,80', '2,40']) {
    if (!(await page.getByRole('heading', { name: 'Escala' }).isVisible())) await abrirDeMais(page, 'Escala');
    await botao(page, 'Digitar a medida').first().click();
    const campo = page.getByLabel('Medida interna, de canto a canto');
    await campo.fill(medida);
    await campo.press('Enter');
    await terminar(page);
  }
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui em escala.')).toBeVisible();
});

test('segundo cômodo desenhado à mão, encostado no primeiro', async ({ page }) => {
  await criarQuarto(page, { comprimento: '2,00' });
  if (!noCelular(page)) {
    await lugar(page, 0, 0);
    await page.locator('.mesa').hover();
    await page.mouse.wheel(0, 240);
  }
  await botao(page, 'Parede').click();
  const medida = page.getByLabel('Medida interna desta parede');
  // Desce do canto, atravessa e volta ao outro canto. O toque erra um pouco.
  await tocar(page, 4.2, 2, 2, 2);
  await tocar(page, 4.2, 3.8, 3, 0);
  await medida.fill('1,80');
  await medida.press('Enter');
  await tocar(page, 0, 3.95, 3, 3);
  await tocar(page, 0, 2, 2, 2);
  await expect(page.getByText(/^Cômodo fechado|Falta medida digitada/)).toBeVisible();
  await quando(async () => (await elementos(page, 'parede')).length).toBe(8);
  // A parede em comum tem 15 cm: a medida do segundo cômodo conta da face de fora dela.
  const nova = (await elementos(page, 'parede'))[4]!;
  expect([nova.a.y, nova.b.y].map((y) => Number(y.toFixed(3)))).toEqual([2.15, 3.95]);
  expect(nova.medida).toEqual({ tipo: 'aferida', valor: 1.8, casas: 2 });
  expect(await tamanhos(page)).toEqual([4.2, 2, 4.2, 2, 1.8, 4.2, 1.8, 4.2]);
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Falta a largura de um cômodo.')).toBeVisible();
});

test('a cópia de um cômodo medido não aparece como medida', async ({ page }) => {
  await criarQuarto(page);
  await tocar(page, 1, -0.07);
  await botao(page, 'Cômodo').click();
  await botao(page, 'Duplicar').click();
  await expect(page.getByText('A cópia vem sem medida.')).toBeVisible();
  await quando(async () => (await elementos(page, 'parede')).length).toBe(8);
  expect((await elementos(page, 'parede')).map((w) => w.medida.tipo === 'aferida')).toEqual([true, false, false, true, false, false, false, false]);
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
});

test('mover só um dos cômodos', async ({ page }) => {
  await criarQuarto(page);
  await juntarBanheiro(page, true);
  const antes = await guardado(page);
  await tocar(page, 6.8, 0.4);
  await botao(page, 'Cômodo').click();
  await arrastar(page, [5.6, -0.07], [5.6, 4.2]);
  await terminar(page);
  const paredes = (c: typeof antes) => c.elementos.filter((e) => e.tipo === 'parede');
  await quando(async () => paredes(await guardado(page))[4]!.a.y > 3).toBe(true);
  const depois = await guardado(page);
  expect(paredes(depois).slice(0, 4)).toEqual(paredes(antes).slice(0, 4));
  expect(await tamanhos(page)).toEqual([4.2, 3.15, 4.2, 3.15, 2.4, 1.8, 2.4, 1.8]);
});

test('arrastar um símbolo do painel até o desenho', async ({ page }) => {
  test.skip(noCelular(page), 'Só no computador.');
  await criarQuarto(page);
  await botao(page, 'Símbolos').click();
  await botao(page, 'Quarto').click();
  const mesa = (await page.locator('.mesa').boundingBox())!;
  const alvo = await lugar(page, 1.4, 1.6);
  await botao(page, 'Berço').dragTo(page.locator('.mesa'), { targetPosition: { x: alvo.x - mesa.x, y: alvo.y - mesa.y } });
  await quando(async () => (await elementos(page, 'simbolo')).map((e) => [e.simbolo, Number(e.x.toFixed(1)), Number(e.y.toFixed(1))])).toEqual([['berco', 1.4, 1.6]]);
});
