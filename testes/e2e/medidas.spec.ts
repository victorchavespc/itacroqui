import { botao, criarQuarto, editar, elementos, expect, guardado, quando, terminar, test, tocar } from './apoio.ts';

test('medida que não bate tira a escala até ser resolvida, e o número digitado não muda', async ({ page }) => {
  await criarQuarto(page);
  await botao(page, 'Vestígio').click();
  await botao(page, 'Faca').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  const [faca] = await elementos(page, 'vestigio');
  await botao(page, 'Medida').click();
  await tocar(page, 0, 0, 3, 3);
  await tocar(page, faca!.x, faca!.y);
  const campo = page.getByRole('textbox', { name: 'Medida no local' });
  await campo.fill('1,50');
  await campo.press('Enter');
  await expect(page.getByText('Não bate com o desenho')).toBeVisible();
  await expect(botao(page, 'Ajustar o desenho para 1,50 m')).toBeInViewport({ ratio: 1 });
  await terminar(page);
  await expect(page.getByText('Uma medida digitada não bate com o desenho. A barra de escala saiu.')).toBeVisible();

  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
  await botao(page, 'Ver o que falta para ter escala').click();

  // Resolver: o desenho vai até a medida, e não o contrário.
  await expect(page.getByText('Foi digitado 1,50 m')).toBeVisible();
  await botao(page, 'Rever a medida').click();
  await botao(page, 'Ajustar o desenho para 1,50 m').click();
  await expect(page.getByText('Não bate com o desenho')).toHaveCount(0);
  await quando(async () => {
    const v = (await elementos(page, 'vestigio'))[0]!;
    return Number(Math.hypot(v.x, v.y).toFixed(3));
  }).toBe(1.5);
  expect((await elementos(page, 'cota'))[0]!.medida).toEqual({ tipo: 'aferida', valor: 1.5, casas: 2 });
});

test('medida informada só vale com a fonte', async ({ page }) => {
  await criarQuarto(page);
  await botao(page, 'Medida').click();
  await tocar(page, 0, 3.15, 3, -3);
  await tocar(page, 4.2, 0, -3, 3);
  await page.getByRole('textbox', { name: 'Medida no local' }).fill('5,25');
  await page.getByRole('textbox', { name: 'Medida no local' }).press('Enter');
  await page.getByText('Informada', { exact: true }).click();
  const fonte = page.getByLabel('Quem informou');
  await quando(async () => (await elementos(page, 'cota'))[0]?.medida).toEqual({ tipo: 'informada', valor: 5.25, casas: 2, fonte: 'fonte a indicar' });
  await fonte.fill('planta do imóvel');
  await fonte.press('Enter');
  await quando(async () => (await elementos(page, 'cota'))[0]!.medida).toEqual({ tipo: 'informada', valor: 5.25, casas: 2, fonte: 'planta do imóvel' });
});

test('parede com medida digitada muda só pela medida', async ({ page }) => {
  await criarQuarto(page);
  await tocar(page, 1, -0.07);
  await editar(page);
  const campo = page.getByLabel('Medida interna, de canto a canto');
  await expect(campo).toHaveValue('4,20');
  await campo.fill('5,1');
  await campo.press('Enter');
  await terminar(page);
  await quando(async () => (await elementos(page, 'parede')).map((w) => Number(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y).toFixed(3)))).toEqual([5.1, 3.15, 5.1, 3.15]);
  // O cômodo continua fechado e em escala.
  expect((await guardado(page)).emEscala).toBe(true);
});
