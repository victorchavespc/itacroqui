import { deflateSync } from 'node:zlib';
import { baixar, botao, criarQuarto, elementos, expect, guardado, guardar, noCelular, quando, terminar, test } from './apoio.ts';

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
  const estilo = { livre: true, seta: 'nenhuma', cor: 'preto', espessura: 'media', tracejada: false, travado: false } as const;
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

/** PNG cinza com um texto de localização embutido, como o que alguns aparelhos gravam. */
function fotoComLocalizacao(largura: number, altura: number): Buffer {
  const tabela = Array.from({ length: 256 }, (_, n) => Array.from({ length: 8 }).reduce<number>((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n) >>> 0);
  const crc = (b: Buffer) => (b.reduce((c, x) => tabela[(c ^ x) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const bloco = (tipo: string, dados: Buffer) => {
    const corpo = Buffer.concat([Buffer.from(tipo), dados]);
    const [tamanho, fim] = [Buffer.alloc(4), Buffer.alloc(4)];
    tamanho.writeUInt32BE(dados.length);
    fim.writeUInt32BE(crc(corpo));
    return Buffer.concat([tamanho, corpo, fim]);
  };
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(largura, 0);
  cabecalho.writeUInt32BE(altura, 4);
  cabecalho.set([8, 0, 0, 0, 0], 8);
  const linhas = Buffer.alloc((largura + 1) * altura, 200);
  for (let y = 0; y < altura; y++) linhas[y * (largura + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('tEXt', Buffer.from('Localizacao\0LUGAR-SECRETO')),
    bloco('IDAT', deflateSync(linhas)),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

test('foto enviada: sai sem escala, reduzida e sem a localização embutida', async ({ page }) => {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Local interno').click();
  await page.getByLabel('Foto ou planta').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: fotoComLocalizacao(3200, 1600) });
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
  const png = await baixar(page, 'Salvar PNG');
  expect(png.bytes.readUInt32BE(16)).toBe(1890);
});
