import { readFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import type { Croqui } from '../../src/dominio/tipos.ts';
import { baixar, botao, criarQuarto, elementos, expect, guardado, guardar, noCelular, quando, terminar, test } from './apoio.ts';
import { png } from './foto.ts';

test('arquivo .croqui: salvar, apagar do aparelho e abrir de novo', async ({ page }) => {
  await criarQuarto(page, { moveis: true });
  await botao(page, 'Vestígio').click();
  await botao(page, 'Pegada').click();
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  const original = await guardado(page);
  await botao(page, 'Exportar').click();
  const arquivo = await baixar(page, 'Salvar arquivo .croqui');
  expect(arquivo.nome).toBe('Croqui 01 - Planta baixa do quarto.croqui');
  await botao(page, 'Voltar ao desenho').click();
  await botao(page, 'Voltar para Meus croquis').click();
  await expect(page.getByText('sem backup')).toHaveCount(0);

  await page.getByRole('button', { name: /^Opções de/ }).click();
  await botao(page, 'Excluir').click();
  await botao(page, 'Excluir').click();
  await expect(page.getByRole('heading', { name: 'Meus croquis' })).toHaveCount(0);

  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: arquivo.nome, mimeType: 'application/octet-stream', buffer: arquivo.bytes });
  await expect(page.locator('.mesa')).toBeVisible();
  const aberto = await guardado(page);
  expect(aberto.elementos).toEqual(original.elementos);
  expect(aberto.titulo).toBe(original.titulo);

  // Abrir de novo o mesmo arquivo não apaga o que já está no aparelho.
  await botao(page, 'Voltar para Meus croquis').click();
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: arquivo.nome, mimeType: 'application/octet-stream', buffer: arquivo.bytes });
  await expect(page.locator('.mesa')).toBeVisible();
  await botao(page, 'Voltar para Meus croquis').click();
  await expect(page.getByRole('button', { name: /^Opções de/ })).toHaveCount(2);
});

test('croqui grande, com muito desenho à mão livre, também vira arquivo e abre de novo', async ({ page }) => {
  await criarQuarto(page);
  await quando(async () => (await guardado(page)).elementos.length > 0).toBe(true);
  const pequeno = await guardado(page);
  const pontos = Array.from({ length: 3000 }, (_, i) => ({ x: 1 + Math.sin(i / 7) * 0.7133331, y: 1 + Math.cos(i / 11) * 0.6123123 }));
  const estilo = { estilo: 'traco', curva: false, livre: true, seta: 'nenhuma', cor: 'preto', espessura: 'media', tracejada: false, travado: false } as const;
  const tracos = ['t1', 't2', 't3', 't4'].map((id) => ({ id, tipo: 'linha' as const, pontos, ...estilo }));
  const grande = { ...pequeno, elementos: [...pequeno.elementos, ...tracos] };
  await guardar(page, grande);
  await page.reload();
  await botao(page, 'Exportar').click();
  const arquivo = await baixar(page, 'Salvar arquivo .croqui');
  await botao(page, 'Voltar ao desenho').click();
  await botao(page, 'Voltar para Meus croquis').click();
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: arquivo.nome, mimeType: 'application/octet-stream', buffer: arquivo.bytes });
  await expect(page.locator('.mesa')).toBeVisible();
  expect((await guardado(page)).elementos).toEqual(grande.elementos);
});

test('no celular: sem o menu de compartilhar, o arquivo é baixado; desistindo, nada muda', async ({ page }) => {
  test.skip(!noCelular(page), 'Só no celular.');
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = () => Promise.reject(new DOMException('', localStorage.getItem('resposta') ?? 'NotAllowedError'));
  });
  await criarQuarto(page);
  await botao(page, 'Exportar').click();
  expect((await baixar(page, 'Salvar arquivo .croqui')).nome).toBe('Croqui 01 - Planta baixa do quarto.croqui');
  await expect(page.getByText('Arquivo .croqui salvo.')).toBeVisible();

  await page.evaluate(() => localStorage.setItem('resposta', 'AbortError'));
  await botao(page, 'Voltar ao desenho').click();
  await botao(page, 'Voltar para Meus croquis').click();
  await page.getByRole('button', { name: /^Opções de/ }).click();
  await botao(page, 'Duplicar').click();
  await expect(page.getByText('sem backup')).toHaveCount(1);
  await botao(page, 'Salvar backup').click();
  await expect(page.getByText('sem backup')).toHaveCount(1);
});

test('arquivo que não é .croqui é recusado com explicação', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: 'laudo.croqui', mimeType: 'application/octet-stream', buffer: Buffer.from('isto não é um croqui') });
  await expect(page.locator('.aviso.com-erro')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Meus croquis' })).toHaveCount(0);
});

test('duplicar e excluir pela lista', async ({ page }) => {
  await criarQuarto(page);
  await botao(page, 'Voltar para Meus croquis').click();
  await page.getByRole('button', { name: /^Opções de/ }).click();
  await botao(page, 'Duplicar').click();
  await expect(page.getByRole('button', { name: /^Opções de/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^Opções de Croqui 02/ })).toBeVisible();
});

test('foto enviada: sai sem escala, reduzida e sem a localização embutida', async ({ page }) => {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Local interno').click();
  await page.getByLabel('Foto ou planta').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png(3200, 1600) });
  await expect(page.locator('.mesa')).toBeVisible();
  const [imagem] = await elementos(page, 'imagem');
  expect(imagem!.travado).toBe(true);
  expect(imagem!.largura / imagem!.altura).toBeCloseTo(2, 2);
  const foto = await page.evaluate(
    () =>
      new Promise<{ largura: number; texto: boolean }>((ok) => {
        const pedido = indexedDB.open('itacroqui');
        pedido.onsuccess = () => {
          const lidas = pedido.result.transaction('fotos').objectStore('fotos').getAll();
          lidas.onsuccess = () => {
            pedido.result.close();
            const [f] = lidas.result as { largura: number; bytes: ArrayBuffer }[];
            ok({ largura: f!.largura, texto: new TextDecoder('latin1').decode(f!.bytes).includes('LUGAR-SECRETO') });
          };
        };
      }),
  );
  expect(foto.texto).toBe(false);
  expect(foto.largura).toBeLessThanOrEqual(3000);
  await botao(page, 'Exportar').click();
  await expect(page.getByText('Sai com o aviso “Croqui ilustrativo, sem escala”.')).toBeVisible();
  const imagemPronta = await baixar(page, 'Salvar PNG');
  expect(imagemPronta.bytes.readUInt32BE(16)).toBe(1890);
});

test('croqui salvo na fase 1 abre igual, do arquivo e do aparelho', async ({ page }) => {
  const antigo = JSON.parse(await readFile('testes/exemplos/croqui-da-fase-1.json', 'utf8')) as Croqui;
  const conferir = async () => {
    await expect(page.locator('.mesa')).toBeVisible();
    const aberto = await guardado(page);
    expect(aberto.elementos).toHaveLength(antigo.elementos.length);
    for (const [i, e] of antigo.elementos.entries()) expect(aberto.elementos[i]).toMatchObject(e);
    await botao(page, 'Exportar').click();
    await expect(page.locator('.tabela tbody tr')).toHaveCount(3);
  };
  await page.goto('/');
  const zip = Buffer.from(zipSync({ 'croqui.json': strToU8(JSON.stringify(antigo)) }));
  await page.getByLabel('Arquivo .croqui').setInputFiles({ name: 'antigo.croqui', mimeType: 'application/octet-stream', buffer: zip });
  await conferir();
  // O que já estava guardado neste aparelho quando o site foi atualizado.
  const { id } = await guardado(page);
  await botao(page, 'Voltar ao desenho').click();
  await botao(page, 'Voltar para Meus croquis').click();
  await guardar(page, { ...antigo, id });
  await page.goto(`/#/croqui/${id}`);
  await page.reload();
  await conferir();
});
