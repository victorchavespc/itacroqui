import { type Page } from '@playwright/test';
import { abrirDeMais, arrastar, baixar, botao, criarVia, editar, elementos, expect, lerPng, noCelular, quando, sessaoDeToque, terminar, test, tocar } from './apoio.ts';

/** Abre a exportação e confere que não há o aviso de croqui sem escala. */
async function exportarEmEscala(page: Page): Promise<void> {
  await botao(page, 'Exportar').click();
  await expect(page.getByRole('heading', { name: 'Exportar' })).toBeVisible();
  await expect(page.getByText('Sai com o aviso')).toHaveCount(0);
}

async function colocar(page: Page, nome: string): Promise<void> {
  if (!(await page.getByPlaceholder('Buscar símbolo').isVisible())) await botao(page, 'Símbolos').first().click();
  await page.getByPlaceholder('Buscar símbolo').fill(nome);
  await botao(page, nome).click();
}

test('rua medida: tem escala, e a sinalização entra alinhada com a pista', async ({ page }) => {
  await criarVia(page, 'Rua', { 'Largura da pista': '8,10', 'Largura da calçada': '2,00' });
  await colocar(page, 'Faixa de pedestres');
  await quando(async () => (await elementos(page, 'simbolo')).length).toBe(1);
  const [faixa] = await elementos(page, 'simbolo');
  expect(faixa!.giro).toBe(90);
  expect(faixa!.largura).toBeCloseTo(8.1, 9);
  expect(faixa!.y).toBeCloseTo(0, 6);
  await terminar(page);
  await colocar(page, 'Carro');
  await terminar(page);
  await quando(async () => (await elementos(page, 'simbolo'))[1]?.giro).toBe(90);

  const [via] = await elementos(page, 'via');
  expect(via!.medidas).toMatchObject({ largura: { tipo: 'aferida', valor: 8.1, casas: 2 }, margem: { tipo: 'aferida', valor: 2, casas: 2 } });
  await exportarEmEscala(page);
  expect(lerPng((await baixar(page, 'Salvar PNG')).bytes)).toMatchObject({ largura: 1890, dpi: 300 });
});

test('marca de frenagem entra inteira na pista, sem subir na calçada', async ({ page }) => {
  await criarVia(page, 'Rua', { 'Largura da pista': '8,00', 'Largura da calçada': '2,00' });
  for (let n = 1; n <= 3; n++) {
    await botao(page, 'Vestígio').click();
    await botao(page, 'Marcas de frenagem').click();
    await quando(async () => (await elementos(page, 'vestigio')).length).toBe(n);
    await terminar(page);
  }
  for (const marca of await elementos(page, 'vestigio')) {
    expect(marca.giro).toBe(90);
    expect(Math.abs(marca.y) + marca.largura / 2).toBeLessThanOrEqual(4);
    expect(Math.abs(marca.x) + marca.altura / 2).toBeLessThanOrEqual(14);
  }
});

test('cruzamento sem medidas ganha escala quando a última delas é digitada', async ({ page }) => {
  await criarVia(page, 'Cruzamento', {});
  await tocar(page, 0, 0);
  await editar(page);
  const digitar = async (nome: string, valor: string) => {
    await page.getByLabel(nome).fill(valor);
    await page.getByLabel(nome).press('Enter');
  };
  await digitar('Largura da pista', '7,20');
  await digitar('Largura da transversal', '6,00');
  await quando(async () => (await elementos(page, 'via'))[0]!.transversal).toBe(6);
  await terminar(page);
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui sem escala.')).toBeVisible();
  await botao(page, 'Digitar a medida').click();
  await digitar('Largura da calçada', '1,80');
  await terminar(page);
  // O resto foi desenhado sem medida: quem diz que segue o local é o Perito.
  await expect(page.getByText('Pôr o croqui em escala?')).toBeVisible();
  await botao(page, 'Pôr em escala').click();
  await abrirDeMais(page, 'Escala');
  await expect(page.getByText('Croqui em escala.')).toBeVisible();
});

test('sem medidas, a via sai sem escala e sem número nenhum', async ({ page }) => {
  await criarVia(page, 'Rotatória', {});
  const [via] = await elementos(page, 'via');
  expect(via!.medidas).toEqual({});
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
});

test('puxar a ponta mostra mais da via, sem mexer na medida', async ({ page }) => {
  await criarVia(page, 'Rua', { 'Largura da pista': '7,00' });
  const [antes] = await elementos(page, 'via');
  await tocar(page, 0, 2);
  await arrastar(page, [antes!.bracos[1]!, 0], [antes!.bracos[1]! - 3, 0]);
  await quando(async () => (await elementos(page, 'via'))[0]!.bracos[1]).toBeCloseTo(antes!.bracos[1]! - 3, 0);
  const [depois] = await elementos(page, 'via');
  expect({ ...depois, bracos: [] }).toEqual({ ...antes, bracos: [] });
});

test('veículo: as vistas entram juntas, com as medidas totais digitadas', async ({ page }) => {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Veículo').click();
  await botao(page, 'Moto').click();
  await page.getByLabel('Comprimento').fill('2,04');
  await page.getByLabel('Largura').fill('0,80');
  await page.getByLabel('Altura').fill('1,10');
  await botao(page, 'Usar estas medidas').click();
  await expect(page.locator('.mesa')).toBeVisible();
  const vistas = await elementos(page, 'simbolo');
  expect(vistas.map((v) => v.simbolo).sort()).toEqual(['moto-frente', 'moto-lateral-direita', 'moto-lateral-esquerda', 'moto-superior', 'moto-traseira']);
  expect(vistas.find((v) => v.simbolo === 'moto-superior')).toMatchObject({ largura: 0.8, altura: 2.04 });
  expect((await elementos(page, 'cota')).map((c) => c.medida)).toEqual(expect.arrayContaining([{ tipo: 'aferida', valor: 2.04, casas: 2 }]));
  await exportarEmEscala(page);
});

test('ir a um campo do fim do painel rola só o painel, e o desenho fica no lugar', async ({ page }) => {
  await criarVia(page, 'Cruzamento', { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' });
  const [v] = await elementos(page, 'via');
  await tocar(page, v!.x + 6, v!.y);
  await editar(page);
  const topo = () => page.locator('.palco').evaluate((e) => e.getBoundingClientRect().top);
  const antes = await topo();
  // O Safari centraliza o campo ao pular com as setas do teclado; aqui se pede o mesmo ao navegador.
  await page.locator('.conteudo input, .conteudo button').last().evaluate((e) => e.scrollIntoView({ block: 'center' }));
  expect(await page.locator('.conteudo').evaluateAll((es) => Math.max(...es.map((e) => e.scrollTop)))).toBeGreaterThan(0);
  expect(await topo()).toBe(antes);
  // Nada fica para fora por baixo: a página inteira não tem como andar, nem em notebook de tela baixa.
  expect(await page.evaluate(() => document.body.scrollHeight - innerHeight)).toBe(0);

  // O teclado do celular encolhe a tela, e o campo em uso continua à vista.
  const escondidos = () =>
    page.evaluate(() => {
      const [e, c] = [document.activeElement!, document.activeElement!.closest('.conteudo')!].map((x) => x.getBoundingClientRect()) as [DOMRect, DOMRect];
      return Math.max(0, c.top - e.top, e.bottom - c.bottom);
    });
  const tela = page.viewportSize()!;
  const campos = page.locator('.conteudo').locator('input:not([type=radio], [type=checkbox])');
  for (let i = 0; i < (await campos.count()); i++) {
    await campos.nth(i).evaluate((e: HTMLElement) => e.focus({ preventScroll: true }));
    await expect.poll(escondidos).toBeLessThan(1);
    if (!noCelular(page)) continue;
    await page.setViewportSize({ ...tela, height: tela.height - 280 });
    await expect.poll(escondidos).toBeLessThan(1);
    await page.setViewportSize(tela);
  }
});

test('com o teclado aberto, o botão de usar as medidas aparece inteiro junto com o campo', async ({ page }) => {
  test.skip(!noCelular(page), 'o teclado só cobre a tela no celular');
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await page.getByRole('button', { name: /^Via pública/ }).click();
  await botao(page, 'Cruzamento').click();
  // No iPhone, a janela não encolhe com o teclado: só a parte à vista. Aqui o navegador encolhe as duas.
  const tela = page.viewportSize()!;
  await page.evaluate((h) => Object.defineProperty(window, 'innerHeight', { get: () => h }), tela.height);
  await page.setViewportSize({ ...tela, height: 400 });
  const sobra = (nome: string) => page.evaluate((n) => {
    const alvo = [...document.querySelectorAll<HTMLElement>('.campo, .principal')].find((e) => e.innerText.includes(n))!.getBoundingClientRect();
    return Math.min(alvo.top - document.querySelector('.topo')!.getBoundingClientRect().bottom, document.querySelector('.tela')!.getBoundingClientRect().bottom - alvo.bottom);
  }, nome);
  for (const campo of ['Largura da pista', 'Largura da transversal']) {
    await page.locator('.tela').evaluate((e) => (e.scrollTop = 0));
    await page.getByLabel(campo).evaluate((e: HTMLElement) => e.focus({ preventScroll: true }));
    await expect.poll(() => sobra('Usar estas medidas')).toBeGreaterThanOrEqual(0);
    expect(await sobra(campo)).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  }
});

test('com o teclado aberto, um toque só no botão basta: a página não anda debaixo do dedo', async ({ page }) => {
  test.skip(!noCelular(page), 'o teclado só cobre a tela no celular');
  // Como no iPhone: pouco depois que o campo perde o foco, o teclado sai e a parte à vista cresce.
  await page.addInitScript(() => {
    const vv = window.visualViewport!;
    let aberto = false;
    Object.defineProperty(vv, 'height', { get: () => (aberto ? 365 : innerHeight) });
    for (const e of ['focusin', 'focusout'])
      document.addEventListener(e, () =>
        setTimeout(() => {
          aberto = document.activeElement?.matches('input') ?? false;
          vv.dispatchEvent(new Event('resize'));
        }, 30),
      );
  });
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await page.getByRole('button', { name: /^Via pública/ }).click();
  await botao(page, 'Cruzamento').click();
  await page.getByLabel('Largura da pista').fill('8,10');
  await page.getByLabel('Largura da transversal').tap();
  await page.keyboard.type('7,00');
  const usar = botao(page, 'Usar estas medidas');
  await usar.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const c = (await usar.boundingBox())!;
  const dedo = await sessaoDeToque(page);
  const ponto = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  if (dedo) {
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] });
    await page.waitForTimeout(120);
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    // No WebKit não dá para segurar o dedo: ele encosta, passa o tempo do teclado sair, e o toque vem no mesmo lugar da tela.
    await usar.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await page.waitForTimeout(120);
    await page.touchscreen.tap(ponto.x, ponto.y);
  }
  await expect(page.locator('.mesa')).toBeVisible({ timeout: 3000 });
});

test('com o teclado aberto, o campo volta à vista se o iPhone rolar o painel por último, e o dedo continua mandando', async ({ page }) => {
  test.skip(!noCelular(page), 'o teclado só cobre a tela no celular');
  await page.addInitScript(() => {
    let altura = 0;
    Object.defineProperty(window.visualViewport!, 'height', { get: () => altura || innerHeight });
    Object.assign(window, { teclado: (h: number, evento: string) => ((altura = h), window.visualViewport!.dispatchEvent(new Event(evento))) });
  });
  const teclado = (h: number, evento: string) =>
    page.evaluate(([a, e]) => (window as unknown as { teclado: (h: number, e: string) => void }).teclado(a as number, e as string), [h, evento]);
  await criarVia(page, 'Cruzamento', { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' });
  const [v] = await elementos(page, 'via');
  await tocar(page, v!.x + 6, v!.y);
  await editar(page);
  const painel = page.locator('.conteudo');
  const giro = page.getByLabel('Giro');
  const cortado = async () => {
    const [c, g] = [(await painel.boundingBox())!, (await giro.boundingBox())!];
    return Math.max(c.y - g.y, g.y + g.height - (c.y + c.height), 0);
  };
  await giro.tap();
  await teclado(500, 'resize');
  // O resto do teclado chega só com o aviso de rolagem.
  await page.waitForTimeout(100);
  await teclado(365, 'scroll');
  await expect.poll(cortado).toBe(0);
  // O navegador desfaz a rolagem depois que o site já mostrou o campo.
  await page.waitForTimeout(400);
  await painel.evaluate((e) => (e.scrollTop -= 60));
  await expect.poll(cortado).toBe(0);
  // Quem rola com o dedo não é puxado de volta.
  const c = (await painel.boundingBox())!;
  const dedo = await sessaoDeToque(page);
  const y = c.y + c.height / 2;
  if (dedo) {
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 12, y: y - 30 }] });
    for (let i = 1; i <= 8; i++) await dedo.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 12, y: y - 30 + i * 14 }] });
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    // Sem dedo de verdade no WebKit: ele encosta e o painel rola.
    await painel.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await painel.evaluate((e) => (e.scrollTop -= 112));
  }
  await page.waitForTimeout(700);
  expect(await cortado()).toBeGreaterThan(20);
});
