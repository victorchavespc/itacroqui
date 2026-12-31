import { type Page } from '@playwright/test';
import { arrastar, botao, criarQuarto, editar, elementos, expect, guardado, quando, terminar, test, tocar } from './apoio.ts';

const distancia = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

async function digitar(page: Page, campo: string | RegExp, valor: string): Promise<void> {
  await page.getByLabel(campo).fill(valor);
  await page.getByLabel(campo).press('Enter');
}

/** Vestígio só com o número, já com o painel de amarrar aberto. */
async function vestigioParaAmarrar(page: Page): Promise<void> {
  await botao(page, 'Vestígio').click();
  await botao(page, 'Só o número').click();
  await botao(page, 'Amarrar').click();
}

/** Marca no desenho o ponto fixo pedido no painel. */
async function marcar(page: Page, qual: string, x: number, y: number): Promise<void> {
  await page.getByRole('group', { name: qual }).getByRole('button', { name: /^(Marcar no desenho|Outro)$/ }).click();
  await tocar(page, x, y);
}

test('triangulação: impossível avisa; com dois lugares, o Perito toca no certo', async ({ page }) => {
  await criarQuarto(page);
  await vestigioParaAmarrar(page);
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  const [antes] = await elementos(page, 'vestigio');
  await marcar(page, 'Primeiro ponto fixo', 0, 0);
  await digitar(page, 'Distância até A', '2,50');
  await marcar(page, 'Segundo ponto fixo', 4.2, 0);
  await digitar(page, 'Distância até B', '1,00');
  await expect(page.getByText('Distâncias impossíveis.')).toBeVisible();
  await expect(page.getByText('No desenho, A e B estão a ≈4,20 m um do outro.')).toBeVisible();

  await digitar(page, 'Distância até B', '2,60');
  await expect(page.getByText('Dois lugares têm essas medidas.')).toBeVisible();
  // Enquanto o lugar não é escolhido, o marcador não sai de onde está e não há barra de escala.
  await quando(async () => (await elementos(page, 'vestigio'))[0]!.amarracao?.medidas[1]?.valor).toBe(2.6);
  expect(distancia((await elementos(page, 'vestigio'))[0]!, antes!)).toBe(0);
  const ao = (2.5 ** 2 - 2.6 ** 2 + 4.2 ** 2) / (2 * 4.2);
  const altura = Math.sqrt(2.5 ** 2 - ao ** 2);
  await tocar(page, ao, altura);
  await expect(page.getByText('Marcador no lugar.')).toBeVisible();
  await quando(async () => distancia((await elementos(page, 'vestigio'))[0]!, { x: ao, y: altura }) < 1e-6).toBe(true);
  const [v] = await elementos(page, 'vestigio');
  expect(v!.amarracao!.medidas).toEqual([{ tipo: 'aferida', valor: 2.5, casas: 2 }, { tipo: 'aferida', valor: 2.6, casas: 2 }]);
  expect((await elementos(page, 'referencia')).map((r) => [r.letra, r.descricao, r.x, r.y])).toEqual([['A', 'Canto da parede', 0, 0], ['B', 'Canto da parede', 4.2, 0]]);

  // Amarrado, o dedo não o tira do lugar.
  await terminar(page);
  await arrastar(page, [ao, altura], [ao + 1, altura - 0.6]);
  await expect(page.getByText('O lugar deste vestígio vem das distâncias digitadas.')).toBeVisible();
  expect(distancia((await elementos(page, 'vestigio'))[0]!, { x: ao, y: altura })).toBeLessThan(1e-6);
});

test('coordenadas a partir do canto, e a tabela para o Word', async ({ page, context, browserName }) => {
  await criarQuarto(page);
  await vestigioParaAmarrar(page);
  await page.getByText('Coordenadas x, y').click();
  await marcar(page, 'Ponto de partida', 0, 0);
  await digitar(page, /^x, /, '1,20');
  await digitar(page, /^y, /, '0,85');
  await tocar(page, 1.2, 0.85);
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  await quando(async () => distancia((await elementos(page, 'vestigio'))[0]!, { x: 1.2, y: 0.85 }) < 1e-6).toBe(true);
  await digitar(page, 'O que é o ponto A', 'Canto da porta <entrada>');
  await terminar(page);

  await botao(page, 'Exportar').click();
  const celulas = page.locator('.tabela td');
  await expect(celulas).toHaveText(['1', 'Vestígio 1', 'A partir de A, 1,20 m ao longo da parede e 0,85 m perpendicular a ela']);
  await expect(page.getByText('Pontos fixos: A, Canto da porta <entrada>.')).toBeVisible();
  if (browserName !== 'chromium') return;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await botao(page, 'Copiar tabela').click();
  await expect(page.getByText(/Tabela copiada/)).toBeVisible();
  const [html, texto] = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return Promise.all(['text/html', 'text/plain'].map(async (t) => (await item!.getType(t)).text()));
  });
  expect(html).toContain('<table');
  expect(html).toContain('&lt;entrada&gt;');
  // O Windows troca a quebra de linha.
  expect(texto!.split(/\r?\n/)[1]).toBe('1\tVestígio 1\tA partir de A, 1,20\u00a0m ao longo da parede e 0,85\u00a0m perpendicular a ela');
});

test('mudar a medida da parede leva junto o ponto fixo e o vestígio amarrado', async ({ page }) => {
  await criarQuarto(page);
  await vestigioParaAmarrar(page);
  await page.getByText('Coordenadas x, y').click();
  await marcar(page, 'Ponto de partida', 4.2, 0);
  await digitar(page, /^x, /, '1,00');
  await digitar(page, /^y, /, '0,80');
  await tocar(page, 3.2, 0.8);
  await expect(page.getByText('Marcador no lugar.')).toBeVisible();
  await terminar(page);
  await tocar(page, 1, -0.07);
  await editar(page);
  await digitar(page, 'Medida interna, de canto a canto', '5,00');
  await terminar(page);
  await quando(async () => (await elementos(page, 'referencia'))[0]!.x).toBeCloseTo(5, 9);
  const [v] = await elementos(page, 'vestigio');
  expect([v!.x, v!.y]).toEqual([expect.closeTo(4, 9), expect.closeTo(0.8, 9)]);
});

test('excluir o ponto fixo avisa que o vestígio perdeu a amarração, e desfazer traz de volta', async ({ page }) => {
  await criarQuarto(page);
  await vestigioParaAmarrar(page);
  await page.getByText('Coordenadas x, y').click();
  await marcar(page, 'Ponto de partida', 0, 0);
  await digitar(page, /^x, /, '1,20');
  await digitar(page, /^y, /, '0,85');
  await tocar(page, 1.2, 0.85);
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio'))[0]!.amarracao?.posicao ?? null).not.toBeNull();
  await tocar(page, 0, 0);
  await botao(page, 'Excluir').click();
  await expect(page.getByText('O vestígio 1 perdeu a amarração: ela partia desse ponto.')).toBeVisible();
  await quando(async () => (await elementos(page, 'vestigio'))[0]!.amarracao).toBeUndefined();
  await page.locator('.aviso').getByRole('button', { name: 'Desfazer' }).click();
  await quando(async () => (await elementos(page, 'vestigio'))[0]!.amarracao?.tipo).toBe('coordenadas');
  expect((await guardado(page)).elementos.some((e) => e.tipo === 'referencia')).toBe(true);
});
