import { abrirDeMais, aproximarComDoisDedos, arrastar, botao, criarEmBranco, criarQuarto, editar, elementos, expect, guardado, lugar, noCelular, quando, terminar, test, tocar } from './apoio.ts';

test('paredes desenhadas à mão, com a medida digitada, fecham um cômodo em escala', async ({ page }) => {
  await criarEmBranco(page);
  await botao(page, 'Parede').click();
  const { folha } = await guardado(page);
  const [x, y] = [folha.x + folha.largura * 0.2, folha.y + folha.altura * 0.2];
  const medida = page.getByLabel('Medida interna desta parede');

  // O toque erra um pouco: a parede tem de sair reta mesmo assim.
  await tocar(page, x, y);
  await tocar(page, x + 3, y, 0, 4);
  await medida.fill('4,20');
  await medida.press('Enter');
  await tocar(page, x + 4.2, y + 2.4, 5, 0);
  await medida.fill('3,15');
  await medida.press('Enter');
  await tocar(page, x, y + 3.15, 4, 5);
  await tocar(page, x, y, 3, 3);

  await expect(page.getByText('Pôr o croqui em escala?')).toBeVisible();
  await botao(page, 'Pôr em escala').click();
  await quando(async () => (await guardado(page)).emEscala).toBe(true);
  const paredes = await elementos(page, 'parede');
  expect(paredes).toHaveLength(4);
  const tamanhos = paredes.map((w) => Number(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y).toFixed(3)));
  expect(tamanhos).toEqual([4.2, 3.15, 4.2, 3.15]);
  expect(paredes.map((w) => w.medida)).toEqual([
    { tipo: 'aferida', valor: 4.2, casas: 2 },
    { tipo: 'aferida', valor: 3.15, casas: 2 },
    { tipo: 'calculada' },
    { tipo: 'calculada' },
  ]);

  // Porta e janela encaixam na parede.
  await botao(page, 'Símbolos').click();
  await botao(page, 'Portas e janelas').click();
  await botao(page, 'Porta').click();
  await quando(async () => (await elementos(page, 'abertura')).length).toBe(1);
  await botao(page, 'Virar').click();
  await quando(async () => (await elementos(page, 'abertura'))[0]!.espelhar).toBe(true);
});

test('arrastar, desfazer e refazer', async ({ page }) => {
  await criarQuarto(page, { moveis: true });
  const cama = async () => (await elementos(page, 'simbolo')).find((e) => e.simbolo === 'cama-de-casal')!;
  const { x, y } = await cama();
  await arrastar(page, [x, y], [2.4, 1.7]);
  await quando(async () => (await cama()).x).toBeCloseTo(2.4, 1);
  await botao(page, 'Desfazer').click();
  await quando(async () => (await cama()).x).toBe(x);
  await botao(page, 'Refazer').click();
  await quando(async () => (await cama()).x).toBeCloseTo(2.4, 1);
});

test('objeto levado até a parede encosta nela', async ({ page }) => {
  await criarQuarto(page);
  await botao(page, 'Símbolos').click();
  await botao(page, 'Guarda-roupa').click();
  const [g] = await (async () => {
    await quando(async () => (await elementos(page, 'simbolo')).length).toBe(1);
    return elementos(page, 'simbolo');
  })();
  await arrastar(page, [g!.x, g!.y], [2, g!.altura / 2 + 0.05]);
  await quando(async () => Number(((await elementos(page, 'simbolo'))[0]!.y - g!.altura / 2).toFixed(4))).toBe(0);
});

test('aproximar e voltar a ver tudo', async ({ page }) => {
  await criarQuarto(page);
  const metro = async () => Number((await page.locator('.mesa').getAttribute('data-origem'))!.split(' ')[2]);
  // Espera a folha se ajustar à tela.
  await lugar(page, 0, 0);
  const antes = await metro();
  if (!(await aproximarComDoisDedos(page, 2, 1.5))) {
    test.skip(noCelular(page), 'Este navegador não simula dois dedos.');
    await page.locator('.mesa').hover();
    await page.mouse.wheel(0, -240);
  }
  expect(await metro()).toBeGreaterThan(antes * 1.3);
  await botao(page, 'Ver tudo').click();
  await expect.poll(metro).toBeCloseTo(antes, 1);
  await expect(botao(page, 'Ver tudo')).toHaveCount(0);
});

test('agrupar, mover junto, duplicar e travar', async ({ page }) => {
  await criarQuarto(page, { moveis: true });
  const moveis = () => elementos(page, 'simbolo');
  const [cama, criado] = [(await moveis()).find((e) => e.simbolo === 'cama-de-casal')!, (await moveis()).find((e) => e.simbolo === 'criado-mudo')!];
  await abrirDeMais(page, 'Escolher vários');
  await tocar(page, cama.x, cama.y);
  await tocar(page, criado.x, criado.y);
  await botao(page, 'Agrupar').click();
  await terminar(page);
  await arrastar(page, [cama.x, cama.y], [cama.x + 0.8, cama.y + 0.3]);
  const desvio = async (id: string) => {
    const [antes, depois] = [[cama, criado].find((e) => e.id === id)!, (await moveis()).find((e) => e.id === id)!];
    return Number((depois.x - antes.x).toFixed(3));
  };
  await quando(async () => (await desvio(cama.id)) > 0.7).toBe(true);
  expect(await desvio(criado.id)).toBe(await desvio(cama.id));

  const quantos = (await moveis()).length;
  await botao(page, 'Duplicar').click();
  await quando(async () => (await moveis()).length).toBe(quantos + 2);
  await botao(page, 'Travar').click();
  await expect(botao(page, 'Excluir')).toHaveCount(0);
  await botao(page, 'Destravar').click();
  await botao(page, 'Excluir').click();
  await quando(async () => (await moveis()).length).toBe(quantos);
});

test('texto, seta e mão livre', async ({ page }) => {
  await criarQuarto(page);
  if (noCelular(page)) await abrirDeMais(page, 'Texto');
  else await botao(page, 'Texto').click();
  await page.getByRole('textbox', { name: 'Texto' }).fill('Quintal');
  await terminar(page);
  await quando(async () => (await elementos(page, 'texto')).map((t) => t.texto)).toEqual(['Quintal']);

  const desenhar = async (nome: string) => {
    if (noCelular(page)) await abrirDeMais(page, 'Desenho');
    else await botao(page, 'Desenho').click();
    await botao(page, nome).click();
  };
  await desenhar('Seta');
  await arrastar(page, [1, 2.4], [2.6, 2.4]);
  await terminar(page);
  await desenhar('Mão livre');
  await arrastar(page, [3, 1], [3.6, 2.2]);
  await terminar(page);
  await quando(async () => (await elementos(page, 'linha')).map((l) => [l.seta, l.livre])).toEqual([
    ['fim', false],
    ['nenhuma', true],
  ]);
});

test('numeração: renumera ao apagar e obedece ao que foi travado', async ({ page }) => {
  await criarQuarto(page);
  for (const nome of ['Estojo', 'Projétil', 'Faca']) {
    await botao(page, 'Vestígio').click();
    await botao(page, nome).click();
    await terminar(page);
  }
  const numeros = async () => (await elementos(page, 'vestigio')).map((v) => `${v.numero} ${v.descricao}`);
  await quando(numeros).toEqual(['1 Estojo', '2 Projétil', '3 Faca']);
  const [primeiro] = await elementos(page, 'vestigio');
  await tocar(page, primeiro!.x, primeiro!.y);
  await botao(page, 'Excluir').click();
  await quando(numeros).toEqual(['1 Projétil', '2 Faca']);

  // Plaqueta 7 no local: o número digitado vale e a numeração fica travada.
  const [projetil] = await elementos(page, 'vestigio');
  await tocar(page, projetil!.x, projetil!.y);
  await editar(page);
  await page.getByLabel('Número da plaqueta').fill('7');
  await terminar(page);
  await quando(async () => [...(await numeros())].sort()).toEqual(['2 Faca', '7 Projétil']);
  expect((await guardado(page)).numeracaoTravada).toBe(true);
});

test('atalhos do teclado', async ({ page }) => {
  test.skip(noCelular(page), 'Só no computador.');
  await criarQuarto(page);
  await botao(page, 'Símbolos').click();
  await botao(page, 'Berço').click();
  const simbolos = () => elementos(page, 'simbolo');
  await quando(async () => (await simbolos()).length).toBe(1);
  const { x } = (await simbolos())[0]!;
  await page.keyboard.press('ArrowRight');
  await quando(async () => (await simbolos())[0]!.x > x).toBe(true);
  await page.keyboard.press('Control+d');
  await quando(async () => (await simbolos()).length).toBe(2);
  await page.keyboard.press('Delete');
  await quando(async () => (await simbolos()).length).toBe(1);
  await page.keyboard.press('Control+z');
  await quando(async () => (await simbolos()).length).toBe(2);
  await page.keyboard.press('Control+y');
  await quando(async () => (await simbolos()).length).toBe(1);
});
