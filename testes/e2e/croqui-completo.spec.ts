import { abrirDeMais, baixar, botao, criarQuarto, editar, elementos, expect, guardado, lerPng, lugar, quando, terminar, test, tocar } from './apoio.ts';

test('do cômodo pronto à imagem para o Word', async ({ page }) => {
  await criarQuarto(page, { moveis: true });
  await expect(page).toHaveURL(/#\/croqui\/[\w-]+$/);

  // Dois vestígios, com descrição e numeração automática.
  await botao(page, 'Vestígio').click();
  await botao(page, 'Estojo').click();
  await editar(page);
  await page.getByLabel('Descrição na legenda').fill('Estojo de munição');
  await terminar(page);
  await botao(page, 'Vestígio').click();
  await botao(page, 'Mancha').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio')).map((v) => [v.numero, v.descricao])).toEqual([
    [1, 'Estojo de munição'],
    [2, 'Mancha'],
  ]);

  // Cota do canto do cômodo até o vestígio 1, com a medida feita no local.
  const [estojo] = await elementos(page, 'vestigio');
  await botao(page, 'Medida').click();
  await tocar(page, 0, 3.15, 3, -4);
  await tocar(page, estojo!.x, estojo!.y);
  const real = Math.hypot(estojo!.x, 3.15 - estojo!.y);
  const digitada = real.toFixed(2).replace('.', ',');
  await page.getByRole('textbox', { name: 'Medida no local' }).fill(digitada);
  await terminar(page);
  await quando(async () => (await elementos(page, 'cota')).map((c) => c.medida)).toEqual([{ tipo: 'aferida', valor: Number(real.toFixed(2)), casas: 2 }]);
  const [cota] = await elementos(page, 'cota');
  expect(cota!.a.ancora).toBeTruthy();
  expect(cota!.b.ancora).toMatchObject({ id: estojo!.id });

  await abrirDeMais(page, 'Norte');
  await terminar(page);
  await quando(async () => (await elementos(page, 'norte')).length).toBe(1);

  await botao(page, 'Exportar').click();
  await expect(page.getByText('Croqui ilustrativo, sem escala')).toHaveCount(0);
  await page.getByLabel('Título', { exact: true }).fill('Croqui 01: Quarto examinado');
  const png = await baixar(page, 'Salvar PNG');
  expect(png.nome).toBe('Croqui 01 - Quarto examinado.png');
  expect(lerPng(png.bytes)).toMatchObject({ largura: 1890, dpi: 300 });
  expect(lerPng(png.bytes).altura).toBeGreaterThan(1000);

  // Preto e branco: nenhum ponto colorido na imagem.
  await page.getByRole('switch', { name: 'Preto e branco' }).check();
  const pb = await baixar(page, 'Salvar PNG');
  const colorido = (bytes: Buffer) =>
    page.evaluate(async (base64) => {
      const foto = new Image();
      foto.src = `data:image/png;base64,${base64}`;
      await foto.decode();
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [foto.width, foto.height];
      const ctx = tela.getContext('2d')!;
      ctx.drawImage(foto, 0, 0);
      const { data } = ctx.getImageData(0, 0, foto.width, foto.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 12) n++;
      return n;
    }, bytes.toString('base64'));
  expect(await colorido(png.bytes)).toBeGreaterThan(200);
  expect(await colorido(pb.bytes)).toBe(0);

  // Volta ao desenho e à lista: está tudo guardado.
  await botao(page, 'Voltar ao desenho').click();
  await expect(page.locator('.mesa')).toBeVisible();
  await botao(page, 'Voltar para Meus croquis').click();
  await expect(page.getByText('Croqui 01: Quarto examinado')).toBeVisible();
});

test('o croqui continua lá depois de recarregar a página', async ({ page }) => {
  await criarQuarto(page);
  await botao(page, 'Símbolos').click();
  await botao(page, 'Cama de casal').click();
  await quando(async () => (await elementos(page, 'simbolo')).length).toBe(1);
  const antes = await guardado(page);
  await page.reload();
  await expect(page.locator('.mesa')).toBeVisible();
  expect(await guardado(page)).toEqual(antes);
  await lugar(page, 0, 0);
});

test('sem as medidas do local, sai sem escala', async ({ page }) => {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Local interno').click();
  // Pedir para usar as medidas sem digitar mostra o que falta.
  await botao(page, 'Usar estas medidas').click();
  await expect(page.getByText('Falta esta medida.')).toHaveCount(2);
  await botao(page, 'Não medi, fazer sem escala').click();
  await expect(page.locator('.mesa')).toBeVisible();
  const c = await guardado(page);
  expect(c.emEscala).toBe(false);
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
  await botao(page, 'Ver o que falta para ter escala').click();
  await expect(page.locator('.mesa')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Escala' })).toBeVisible();
});

test('copiar imagem', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Só o Chromium deixa ler a área de transferência no teste.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await criarQuarto(page);
  await botao(page, 'Exportar').click();
  await botao(page, 'Copiar imagem').click();
  await expect(page.getByText('Imagem copiada. Cole no Word e confira a largura: 16 cm.')).toBeVisible();
  const largura = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return (await createImageBitmap(await item!.getType('image/png'))).width;
  });
  expect(largura).toBe(1890);
});
