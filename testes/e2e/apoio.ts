// Ajuda para montar croquis no navegador do jeito que uma pessoa faria. Nada de caso real aqui.
import { readFile } from 'node:fs/promises';
import { type CDPSession, expect, type Page, test as base } from '@playwright/test';
import type { Croqui, Elemento } from '../../src/dominio/tipos.ts';

export { expect };

/** Todo teste falha se a página der erro ou pedir qualquer coisa a outro endereço. */
export const test = base.extend<{ vigia: void }>({
  vigia: [
    async ({ page }, usar) => {
      const problemas: string[] = [];
      page.on('pageerror', (e) => problemas.push(`Erro: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') problemas.push(`Console: ${m.text()}`);
      });
      page.on('request', (r) => {
        const u = new URL(r.url());
        if (/^https?:$/.test(u.protocol) && u.hostname !== 'localhost') problemas.push(`Pedido para fora: ${r.url()}`);
      });
      await usar();
      expect(problemas).toEqual([]);
    },
    { auto: true },
  ],
});

export const noCelular = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < 600;

export async function criarQuarto(page: Page, { largura = '4,20', comprimento = '3,15', moveis = false } = {}): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Novo croqui' }).click();
  await page.getByRole('button', { name: 'Local interno' }).click();
  await page.getByLabel('Largura').fill(largura);
  await page.getByLabel('Comprimento').fill(comprimento);
  if (moveis) await page.getByRole('switch', { name: /móveis/ }).check();
  await page.getByRole('button', { name: 'Usar estas medidas' }).click();
  await expect(page.locator('.mesa')).toBeVisible();
}

export async function criarEmBranco(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Novo croqui' }).click();
  await page.getByRole('button', { name: 'Em branco' }).click();
  await expect(page.locator('.mesa')).toBeVisible();
}

export async function criarVia(page: Page, base: string, medidas: Record<string, string>): Promise<void> {
  await page.goto('/');
  await botao(page, 'Novo croqui').click();
  await botao(page, 'Via pública e trânsito').click();
  await botao(page, base).click();
  for (const [nome, valor] of Object.entries(medidas)) await page.getByLabel(nome).fill(valor);
  await botao(page, Object.keys(medidas).length > 0 ? 'Usar estas medidas' : 'Não medi, fazer sem escala').click();
  await expect(page.locator('.mesa')).toBeVisible();
}

// ---------------------------------------------------------------- desenho

/** Lugar na tela de um ponto do desenho, em metros. Espera a vista parar de se mexer. */
export async function lugar(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const mesa = page.locator('.mesa');
  let antes = '';
  await expect
    .poll(async () => {
      const agora = `${await mesa.getAttribute('data-origem')} ${JSON.stringify(await mesa.boundingBox())}`;
      const parada = agora === antes;
      antes = agora;
      return parada;
    })
    .toBe(true);
  const [ox, oy, metro] = (await mesa.getAttribute('data-origem'))!.split(' ').map(Number) as [number, number, number];
  const caixa = (await mesa.boundingBox())!;
  return { x: caixa.x + ox + x * metro, y: caixa.y + oy + y * metro };
}

/** Toca (ou clica) num ponto do desenho. `dx` e `dy` são pixels de erro, como o de um dedo. */
export async function tocar(page: Page, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const p = await lugar(page, x, y);
  if (noCelular(page)) await page.touchscreen.tap(p.x + dx, p.y + dy);
  else await page.mouse.click(p.x + dx, p.y + dy);
}

type Ponto = readonly [number, number];
const sessoes = new WeakMap<Page, CDPSession | null>();

/** Toque de verdade no Chromium. O WebKit do Playwright não tem isso: lá o arrasto é com o mouse. */
export async function sessaoDeToque(page: Page): Promise<CDPSession | null> {
  if (!sessoes.has(page)) {
    const deToque = noCelular(page) && page.context().browser()?.browserType().name() === 'chromium';
    sessoes.set(page, deToque ? await page.context().newCDPSession(page) : null);
  }
  return sessoes.get(page)!;
}

export async function arrastar(page: Page, de: Ponto, ate: Ponto): Promise<void> {
  const [a, b] = [await lugar(page, ...de), await lugar(page, ...ate)];
  const cdp = await sessaoDeToque(page);
  const passos = 10;
  const em = (i: number) => ({ x: a.x + ((b.x - a.x) * i) / passos, y: a.y + ((b.y - a.y) * i) / passos });
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [em(0)] });
    for (let i = 1; i <= passos; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [em(i)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= passos; i++) await page.mouse.move(em(i).x, em(i).y);
    await page.mouse.up();
  }
}

/** Dois dedos se afastando. Devolve false onde não dá para simular. */
export async function aproximarComDoisDedos(page: Page, x: number, y: number): Promise<boolean> {
  const c = await lugar(page, x, y);
  const cdp = await sessaoDeToque(page);
  if (!cdp) return false;
  const dedos = (aberto: number) => [
    { x: c.x - aberto, y: c.y, id: 0 },
    { x: c.x + aberto, y: c.y, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(30) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(30 + i * 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return true;
}

// ---------------------------------------------------------------- formulários

export const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });

/** No celular o formulário abre em "Editar"; no computador ele já está ao lado. */
export async function editar(page: Page): Promise<void> {
  if (noCelular(page)) await botao(page, 'Editar').click();
}

/** Fecha o formulário, tira a seleção e larga a ferramenta. */
export async function terminar(page: Page): Promise<void> {
  const selecionar = page.getByRole('toolbar').getByRole('button', { name: 'Selecionar', exact: true });
  while (!(await selecionar.isVisible())) await botao(page, 'Pronto').click();
  await selecionar.click();
}

export async function abrirDeMais(page: Page, nome: string): Promise<void> {
  await botao(page, 'Mais').click();
  await botao(page, nome).click();
}

// ---------------------------------------------------------------- o que ficou guardado

/** O croqui aberto, como está guardado no aparelho. */
export async function guardado(page: Page): Promise<Croqui> {
  return page.evaluate(
    () =>
      new Promise<Croqui>((ok, erro) => {
        const id = location.hash.split('/')[2]!;
        const pedido = indexedDB.open('itacroqui');
        pedido.onerror = () => erro(pedido.error);
        pedido.onsuccess = () => {
          const lido = pedido.result.transaction('croquis').objectStore('croquis').get(id);
          lido.onsuccess = () => {
            pedido.result.close();
            ok(lido.result as Croqui);
          };
        };
      }),
  );
}

/** Põe um croqui no lugar do que está guardado. Só aparece depois de recarregar a página. */
export async function guardar(page: Page, croqui: Croqui): Promise<void> {
  await page.evaluate(
    (novo) =>
      new Promise<void>((ok, erro) => {
        const pedido = indexedDB.open('itacroqui');
        pedido.onerror = () => erro(pedido.error);
        pedido.onsuccess = () => {
          const tx = pedido.result.transaction('croquis', 'readwrite');
          tx.objectStore('croquis').put(novo);
          tx.oncomplete = () => {
            pedido.result.close();
            ok();
          };
        };
      }),
    croqui,
  );
}

export async function elementos<T extends Elemento['tipo']>(page: Page, tipo: T): Promise<Extract<Elemento, { tipo: T }>[]> {
  return (await guardado(page)).elementos.filter((e): e is Extract<Elemento, { tipo: T }> => e.tipo === tipo);
}

/**
 * Espera o salvamento automático alcançar o que se vê na tela. O objeto que ainda não foi guardado faz a leitura falhar:
 * é só tentar de novo, e o motivo aparece se ele nunca chegar.
 */
export const quando = <T>(ler: () => Promise<T>) => expect.poll(() => ler().catch((e: unknown) => `ainda não: ${String(e)}`), { timeout: 5000 });

// ---------------------------------------------------------------- arquivos

export async function baixar(page: Page, nomeDoBotao: string): Promise<{ nome: string; bytes: Buffer; caminho: string }> {
  const espera = page.waitForEvent('download');
  await botao(page, nomeDoBotao).click();
  const arquivo = await espera;
  const caminho = await arquivo.path();
  // O WebKit do Linux, que só existe nos testes, troca os espaços do nome por "_".
  return { nome: arquivo.suggestedFilename().replaceAll('_', ' '), bytes: await readFile(caminho), caminho };
}

/** Tamanho e resolução gravados no PNG. */
export function lerPng(bytes: Buffer): { largura: number; altura: number; dpi: number } {
  const p = bytes.indexOf('pHYs');
  return { largura: bytes.readUInt32BE(16), altura: bytes.readUInt32BE(20), dpi: p > 0 ? Math.round(bytes.readUInt32BE(p + 4) * 0.0254) : 0 };
}
