import { readFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import type { Croqui } from '../../src/dominio/tipos.ts';
import { abrirDeMais, arrastar, baixar, botao, criarQuarto, criarVia, editar, elementos, expect, guardado, guardar, lerPng, noCelular, quando, terminar, test, tocar } from './apoio.ts';

const MEDIDAS = { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' };

test('veículo: posição, cor e etiqueta vão para o desenho e para a legenda', async ({ page }) => {
  await criarVia(page, 'Cruzamento', MEDIDAS);
  await botao(page, 'Símbolos').first().click();
  await botao(page, 'Hatch').click();
  await editar(page);
  await page.getByRole('group', { name: 'Como está' }).getByRole('button', { name: 'Capotado' }).click();
  await page.getByRole('group', { name: 'Cor' }).getByRole('button', { name: 'Vermelha' }).click();
  await quando(async () => (await elementos(page, 'simbolo'))[0]).toMatchObject({ simbolo: 'hatch-capotado', cor: 'vermelho', etiqueta: { texto: 'V1', descricao: '' } });
  // A posição é escolha do Perito e não muda o lugar nem o tamanho de comprimento do veículo.
  await terminar(page);
  await botao(page, 'Símbolos').first().click();
  await botao(page, 'Moto').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'simbolo')).map((e) => e.etiqueta?.texto)).toEqual(['V1', 'V2']);

  // Girar o desenho inteiro leva tudo, e a medida digitada continua a mesma.
  const antes = await guardado(page);
  await abrirDeMais(page, 'Girar o desenho');
  await botao(page, 'Girar 15 graus para a direita').click();
  await quando(async () => (await elementos(page, 'via'))[0]!.giro).toBe(15);
  const depois = await guardado(page);
  expect(depois.elementos.find((e) => e.tipo === 'via')).toMatchObject({ medidas: (antes.elementos.find((e) => e.tipo === 'via') as { medidas: unknown }).medidas });
});

test('quadriculado: o que se arrasta para nos cruzamentos', async ({ page }) => {
  await criarQuarto(page);
  await abrirDeMais(page, 'Grade');
  await page.getByRole('switch', { name: /Grudar/ }).check();
  await page.getByLabel('Um quadrado vale').fill('0,5');
  await page.getByLabel('Um quadrado vale').press('Enter');
  await quando(async () => (await guardado(page)).grade).toEqual({ mostrar: true, grudar: true, lado: 0.5 });
  await botao(page, 'Fechar').click();
  await botao(page, 'Vestígio').click();
  await botao(page, 'Só o número').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  const [v] = await elementos(page, 'vestigio');
  await arrastar(page, [v!.x, v!.y], [1.13, 1.42]);
  await quando(async () => (await elementos(page, 'vestigio')).map((e) => [e.x, e.y])).toEqual([[expect.closeTo(1, 9), expect.closeTo(1.5, 9)]]);
});

test('muro e cerca são desenhados de um ponto ao outro e podem fazer curva', async ({ page }) => {
  await criarVia(page, 'Rua', { 'Largura da pista': '8,10' });
  if (noCelular(page)) await botao(page, 'Mais').click();
  await botao(page, 'Desenho').click();
  await botao(page, 'Muro').click();
  await arrastar(page, [-6, 6], [5, 6]);
  await quando(async () => (await elementos(page, 'linha'))[0]).toMatchObject({ estilo: 'muro', curva: false });
  await editar(page);
  await page.getByText('Em curva', { exact: true }).click();
  await quando(async () => (await elementos(page, 'linha'))[0]!.pontos.length).toBe(3);
});

test('exportar: estilos, fundo transparente, alta definição e PDF em A4', async ({ page }) => {
  await criarVia(page, 'Cruzamento', MEDIDAS);
  await botao(page, 'Exportar').click();
  const tecnico = await baixar(page, 'Salvar PNG');
  await page.getByText('Realista', { exact: true }).click();
  const realista = await baixar(page, 'Salvar PNG');
  await page.getByText('À mão', { exact: true }).click();
  const aMao = await baixar(page, 'Salvar PNG');
  expect(lerPng(realista.bytes)).toEqual({ ...lerPng(tecnico.bytes), largura: 1890, dpi: 300 });
  expect(new Set([tecnico, realista, aMao].map((a) => a.bytes.toString('base64'))).size).toBe(3);
  await quando(async () => (await guardado(page)).saida.estilo).toBe('mao');
  await page.getByText('Técnico', { exact: true }).click();

  await page.getByRole('switch', { name: /Fundo transparente/ }).check();
  const cor = async (bytes: Buffer) =>
    page.evaluate(async (dados) => {
      const img = await createImageBitmap(new Blob([Uint8Array.from(atob(dados), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [4, 4];
      const ctx = tela.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(1, 1, 1, 1).data];
    }, bytes.toString('base64'));
  expect(await cor(tecnico.bytes)).toEqual([255, 255, 255, 255]);
  expect((await cor((await baixar(page, 'Salvar PNG')).bytes))[3]).toBe(0);

  await page.getByRole('switch', { name: /Alta definição/ }).check();
  const alta = lerPng((await baixar(page, 'Salvar PNG')).bytes);
  expect(alta.largura).toBeGreaterThan(3000);
  // Mais pontos nos mesmos 16 cm.
  expect((alta.largura / alta.dpi) * 25.4).toBeCloseTo(160, 0);

  await page.getByText('Dados do caso, para o PDF').click();
  await page.getByLabel('Município').fill('Cidade Exemplo');
  await page.getByLabel('Município').press('Enter');
  await quando(async () => (await guardado(page)).dados.municipio).toBe('Cidade Exemplo');
  const pdf = await baixar(page, 'Salvar PDF');
  expect(pdf.nome).toBe('Croqui 01 - Cruzamento de vias.pdf');
  expect(pdf.bytes.subarray(0, 8).toString()).toBe('%PDF-1.4');
  expect(pdf.bytes.toString('latin1')).toContain('/MediaBox [0 0 595.276 841.89]');
});

test('no iPhone, o PDF vai pelo menu do aparelho, com o nome certo, e o PNG é baixado', async ({ page }) => {
  await page.addInitScript(() => {
    const enviados: string[] = [];
    Object.defineProperties(navigator, {
      userAgent: { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' },
      canShare: { value: () => true },
      share: { value: async ({ files }: { files: File[] }) => void enviados.push(`${files[0]!.name} ${files[0]!.type}`) },
    });
    Object.assign(window, { enviados });
  });
  const enviados = () => page.evaluate(() => (window as unknown as { enviados: string[] }).enviados);
  await criarVia(page, 'Cruzamento', { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' });
  await botao(page, 'Exportar').click();
  expect((await baixar(page, 'Salvar PNG')).nome).toBe('Croqui 01 - Cruzamento de vias.png');
  expect(await enviados()).toEqual([]);
  await botao(page, 'Salvar PDF').click();
  await expect.poll(enviados).toEqual(['Croqui 01 - Cruzamento de vias.pdf application/pdf']);
});

test('início: busca entre os croquis e backup de todos', async ({ page }) => {
  const exemplo = JSON.parse(await readFile('testes/exemplos/croqui-da-fase-2.json', 'utf8')) as Croqui;
  const titulos = ['Colisão na avenida', 'Quarto', 'Sala', 'Praça', 'Garagem'];
  const pastas = Object.fromEntries(titulos.map((titulo, i) => [`croquis/${i}/croqui.json`, strToU8(JSON.stringify({ ...exemplo, id: `exemplo-${i}`, titulo }))]));
  await page.goto('/');
  // Um de cada vez, como quem abre arquivos antigos.
  for (const dados of Object.values(pastas)) {
    await page.getByLabel('Arquivo .croqui').setInputFiles({ name: 'x.croqui', mimeType: 'application/octet-stream', buffer: Buffer.from(zipSync({ 'croqui.json': dados })) });
    await expect(page.locator('.mesa')).toBeVisible();
    await botao(page, 'Voltar para Meus croquis').click();
  }
  const cartoes = page.getByRole('button', { name: /^Opções de/ });
  await expect(cartoes).toHaveCount(5);
  // O corretor do iPhone trocaria a palavra buscada.
  await expect(page.getByLabel('Buscar croqui')).toHaveAttribute('autocorrect', 'off');
  await page.getByLabel('Buscar croqui').fill('colisao');
  await expect(cartoes).toHaveCount(1);
  await page.getByLabel('Buscar croqui').fill('nada disso');
  await expect(page.getByText('Nenhum croqui com')).toBeVisible();
  await page.getByLabel('Buscar croqui').fill('');

  const backup = await baixar(page, 'Backup de todos (5)');
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: backup.nome, mimeType: 'application/octet-stream', buffer: backup.bytes });
  await expect(cartoes).toHaveCount(10);
});

test('croqui salvo na fase 2 abre igual', async ({ page }) => {
  const antigo = JSON.parse(await readFile('testes/exemplos/croqui-da-fase-2.json', 'utf8')) as Croqui;
  await page.goto('/');
  const zip = Buffer.from(zipSync({ 'croqui.json': strToU8(JSON.stringify(antigo)) }));
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: 'antigo.croqui', mimeType: 'application/octet-stream', buffer: zip });
  await expect(page.locator('.mesa')).toBeVisible();
  const { id } = await guardado(page);
  // O que já estava guardado neste aparelho quando o site foi atualizado.
  await guardar(page, { ...antigo, id });
  await page.reload();
  await expect(page.locator('.mesa')).toBeVisible();
  await botao(page, 'Exportar').click();
  await expect(page.locator('.tabela tbody tr')).toHaveCount(1);
  await expect(page.getByText('Sai com o aviso')).toHaveCount(0);
  const aberto = await guardado(page);
  for (const [i, e] of antigo.elementos.entries()) expect(aberto.elementos[i]).toMatchObject(e);
});

test('aparência escura: muda o site, nunca a folha', async ({ page }) => {
  await page.goto('/');
  await botao(page, 'Ajuda e aparência').click();
  const fundo = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.getByText('Clara', { exact: true }).click();
  const claro = await fundo();
  await page.getByText('Escura', { exact: true }).click();
  await quando(fundo).not.toBe(claro);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Escura' })).toBeChecked();
  await criarVia(page, 'Rua', { 'Largura da pista': '8,10' });
  await botao(page, 'Exportar').click();
  const { bytes } = await baixar(page, 'Salvar PNG');
  await botao(page, 'Voltar ao desenho').click();
  await botao(page, 'Voltar para Meus croquis').click();
  await botao(page, 'Ajuda e aparência').click();
  await page.getByText('Clara', { exact: true }).click();
  await botao(page, 'Voltar').click();
  await page.locator('.croquis .abrir').click();
  await botao(page, 'Exportar').click();
  expect((await baixar(page, 'Salvar PNG')).bytes.equals(bytes)).toBe(true);
});

test('vista em 3D: mostra, muda de lugar e salva a foto com 16 cm', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'O motor do Safari dos testes não tem placa de vídeo.');
  await criarVia(page, 'Cruzamento', MEDIDAS);
  await botao(page, 'Símbolos').first().click();
  await botao(page, 'Carro').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'simbolo')).length).toBe(1);
  await abrirDeMais(page, 'Ver em 3D');
  await expect(page.getByRole('img', { name: /^Vista em 3D/ })).toBeVisible();
  await expect(page.getByText('Vista 3D ilustrativa, sem escala. Alturas não medidas.')).toBeVisible();
  await botao(page, 'De quem dirige').click();
  await expect(botao(page, 'De quem dirige')).toHaveAttribute('aria-pressed', 'true');
  const foto = await baixar(page, 'Salvar foto');
  expect(foto.nome).toBe('Croqui 01 - Cruzamento de vias 3D.png');
  const { largura, altura, dpi } = lerPng(foto.bytes);
  expect([largura, altura]).toEqual([1920, 1080]);
  expect((largura / dpi) * 25.4).toBeCloseTo(160, 0);
  // Ver em 3D não muda o croqui, e entrar de novo funciona.
  await botao(page, 'Voltar').click();
  await expect(page.locator('.mesa')).toBeVisible();
  await abrirDeMais(page, 'Ver em 3D');
  await expect(page.getByRole('img', { name: /^Vista em 3D/ })).toBeVisible();
  await expect(botao(page, 'Salvar foto')).toBeEnabled();
});

test('depois da primeira visita, o site abre e exporta sem internet', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Só o Chromium desliga a internet nos testes.');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await criarQuarto(page);
  await botao(page, 'Exportar').click();
  expect(lerPng((await baixar(page, 'Salvar PNG')).bytes).largura).toBe(1890);
  await botao(page, 'Voltar ao desenho').click();
  await abrirDeMais(page, 'Ver em 3D');
  await expect(page.getByRole('img', { name: /^Vista em 3D/ })).toBeVisible();
  await tocarSemEfeito(page);
  await context.setOffline(false);
});

/** Um toque na vista 3D não pode dar erro. */
async function tocarSemEfeito(page: Parameters<typeof tocar>[0]): Promise<void> {
  const caixa = (await page.getByRole('img', { name: /^Vista em 3D/ }).boundingBox())!;
  await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
}
