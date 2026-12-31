// O que só faz falta a quem usa mouse e teclado.
import { type Page } from '@playwright/test';
import { png } from './foto.ts';
import { abrirDeMais, botao, criarVia, elementos, expect, guardado, noCelular, terminar, test, tocar } from './apoio.ts';

test.beforeEach(({ page }) => test.skip(noCelular(page), 'só no computador'));

const RUA = { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' };

/** Arrasta um arquivo da pasta para cima da página. Devolve se o site cuidou dele, em vez de deixar o navegador abri-lo. */
const soltar = (page: Page, onde: string, nome: string, tipo: string, base64 = 'AAAA') =>
  page.locator(onde).evaluate(
    (alvo, [n, t, b]) => {
      const dados = new DataTransfer();
      dados.items.add(new File([Uint8Array.from(atob(b!), (c) => c.charCodeAt(0))], n!, { type: t! }));
      return ['dragover', 'drop'].every((e) => !alvo.dispatchEvent(new DragEvent(e, { bubbles: true, cancelable: true, dataTransfer: dados })));
    },
    [nome, tipo, base64],
  );

test('com mouse comum, todas as categorias e todas as posições ficam à vista, sem rolar para o lado', async ({ page }) => {
  await criarVia(page, 'Cruzamento', RUA);
  const foraDaTela = (fila: string) =>
    page.locator(fila).evaluate((f) => {
      const c = f.getBoundingClientRect();
      return [...f.children].filter((b) => b.getBoundingClientRect().right > c.right + 1 || b.getBoundingClientRect().left < c.left - 1).length;
    });
  await expect(page.getByRole('group', { name: 'Categorias' }).getByRole('button')).toHaveCount(10);
  expect(await foraDaTela('.chips.fila')).toBe(0);
  await botao(page, 'Banheiro').click();
  await expect(botao(page, 'Banheiro')).toHaveAttribute('aria-pressed', 'true');
  await botao(page, 'Veículos').click();
  await botao(page, 'Hatch').click();
  expect(await page.locator('.posicoes > *').count()).toBeGreaterThan(3);
  expect(await foraDaTela('.posicoes')).toBe(0);
  await terminar(page);

  // Com o Word do lado, o site fica com metade da tela.
  await page.setViewportSize({ width: 768, height: 730 });
  await botao(page, 'Símbolos').click();
  await expect(page.getByPlaceholder('Buscar símbolo')).toBeVisible();
  expect(await foraDaTela('.chips.fila')).toBe(0);
  await expect(botao(page, 'Carro')).toBeInViewport({ ratio: 1 });
});

test('em notebook de tela baixa, todas as ferramentas cabem, sem barra de rolagem', async ({ page }) => {
  await criarVia(page, 'Cruzamento', RUA);
  const barra = page.locator('.barra');
  for (const height of [585, 506]) {
    await page.setViewportSize({ width: 1280, height });
    await expect(barra.getByRole('button')).toHaveCount(8);
    expect(await barra.evaluate((b) => b.scrollHeight - b.clientHeight), `sobra na altura, janela de ${height}`).toBeLessThanOrEqual(0);
    expect(await barra.evaluate((b) => [...b.children].filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent))).toEqual([]);
    await expect(botao(page, 'Mais')).toBeInViewport({ ratio: 1 });
  }
});

test('soltar um arquivo da pasta não tira o croqui da tela, e a foto solta no lugar certo começa um croqui', async ({ page }) => {
  await criarVia(page, 'Cruzamento', RUA);
  const endereco = page.url();
  expect(await soltar(page, '.mesa', 'foto.png', 'image/png')).toBe(true);
  await expect(page.getByText('Minha foto ou planta')).toBeVisible();
  expect(page.url()).toBe(endereco);

  await page.goto('/#/novo/via');
  await expect(botao(page, 'Minha foto ou planta')).toBeVisible();
  const foto = png(400, 300).toString('base64');
  expect(await soltar(page, '.tela', 'planta.png', 'image/png', foto)).toBe(true);
  await expect(page.locator('.mesa')).toBeVisible();
  expect((await guardado(page)).elementos.map((e) => e.tipo)).toEqual(['imagem']);
});

test('a ajuda fala de mouse a quem usa mouse', async ({ page }) => {
  await criarVia(page, 'Cruzamento', RUA);
  await expect(page.locator('.ajuda')).toContainText('Clique');
  const [v] = await elementos(page, 'via');
  await tocar(page, v!.x + 6, v!.y);
  await terminar(page);
  await abrirDeMais(page, 'Ver em 3D');
  await expect(page.getByText('A roda do mouse aproxima, e o botão direito move.')).toBeVisible();
  await expect(page.getByText('dois dedos')).toHaveCount(0);
});
