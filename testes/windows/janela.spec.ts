// O que só o Windows mostra: a área de transferência dele, de onde o Word cola, e as telas de verdade.
import { execFileSync } from 'node:child_process';
import { type Page } from '@playwright/test';
import { abrirDeMais, baixar, botao, criarVia, elementos, expect, lerPng, lugar, quando, terminar, test, tocar } from '../e2e/apoio.ts';

const noWindows = process.platform === 'win32';

/** Lê a área de transferência por fora do navegador, como o Word lê. */
function areaDeTransferencia(): { formatos: string[]; largura: number; altura: number; canto: string; html: string; texto: string } {
  const roteiro = `
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $c = [System.Windows.Forms.Clipboard]
    $d = $c::GetDataObject()
    $i = $c::GetImage()
    $h = $d.GetData('HTML Format')
    if ($h -is [System.IO.Stream]) { $h = [System.Text.Encoding]::UTF8.GetString($h.ToArray()) }
    $b = { param($t) if ($t) { [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes([string]$t)) } else { '' } }
    @{ formatos = @($d.GetFormats()); largura = $(if ($i) { $i.Width } else { 0 }); altura = $(if ($i) { $i.Height } else { 0 });
       canto = $(if ($i) { $i.GetPixel(3, 3).Name } else { '' }); html = (& $b $h); texto = (& $b $c::GetText()) } | ConvertTo-Json -Compress`;
  const lido = JSON.parse(execFileSync('powershell', ['-NoProfile', '-STA', '-Command', roteiro], { encoding: 'utf8' })) as ReturnType<typeof areaDeTransferencia>;
  const claro = (b: string) => Buffer.from(b, 'base64').toString('utf8');
  return { ...lido, html: claro(lido.html), texto: claro(lido.texto) };
}

async function colocar(page: Page, nome: string): Promise<void> {
  if (!(await page.getByPlaceholder('Buscar símbolo').isVisible())) await botao(page, 'Símbolos').first().click();
  await page.getByPlaceholder('Buscar símbolo').fill(nome);
  await botao(page, nome).click();
}

test('do cruzamento ao Word: copiar a imagem e a tabela, salvar PNG e PDF', async ({ page, context }, teste) => {
  // Fora do teste, o navegador libera a cópia sozinho, no clique.
  await context.grantPermissions(['clipboard-write']);
  const captura = (nome: string) => page.screenshot({ path: `capturas-windows/${process.env.NAVEGADOR ?? 'ensaio'}-${teste.project.name}-${nome}.png` });
  await page.goto('/');
  await captura('inicio');
  await criarVia(page, 'Cruzamento', { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' });
  await colocar(page, 'Hatch');
  await terminar(page);
  await botao(page, 'Vestígio').click();
  await botao(page, 'Estojo').click();
  await page.getByLabel('Descrição na legenda').fill('Estojo de munição, próximo ao meio-fio');
  await captura('editor-com-painel');
  await terminar(page);
  await quando(async () => (await elementos(page, 'vestigio'))[0]?.descricao).toBe('Estojo de munição, próximo ao meio-fio');
  await captura('editor');

  // A roda do mouse aproxima onde o mouse está.
  const metro = async () => Number((await page.locator('.mesa').getAttribute('data-origem'))!.split(' ')[2]);
  const antes = await metro();
  const p = await lugar(page, 0, 0);
  await page.mouse.move(p.x, p.y);
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(metro).toBeGreaterThan(antes * 1.3);
  await captura('aproximado');
  await page.keyboard.press('0');

  // Os atalhos que todo mundo já conhece do Windows.
  const [v] = await elementos(page, 'vestigio');
  await tocar(page, v!.x, v!.y);
  await page.keyboard.press('Delete');
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(0);
  await page.keyboard.press('Control+z');
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);
  await page.keyboard.press('Control+y');
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(0);
  await page.keyboard.press('Control+z');
  await quando(async () => (await elementos(page, 'vestigio')).length).toBe(1);

  await botao(page, 'Exportar').click();
  await expect(page.locator('.botoes-de-saida button:disabled')).toHaveCount(0);
  await captura('exportar');
  const png = await baixar(page, 'Salvar PNG');
  const { largura, altura, dpi } = lerPng(png.bytes);
  expect({ nome: png.nome, largura, dpi }).toEqual({ nome: 'Croqui 01 - Cruzamento de vias.png', largura: 1890, dpi: 300 });
  const pdf = await baixar(page, 'Salvar PDF');
  expect(pdf.nome).toBe('Croqui 01 - Cruzamento de vias.pdf');
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');

  await botao(page, 'Copiar imagem').click();
  await expect(page.getByText(/copiada/i).first()).toBeVisible();
  if (noWindows) {
    const a = areaDeTransferencia();
    console.log(`imagem: ${JSON.stringify(a)}`);
    expect(a).toMatchObject({ largura: 1890, altura, canto: 'ffffffff' });
  }
  await captura('imagem-copiada');

  await botao(page, 'Copiar tabela').click();
  await expect(page.getByText(/tabela copiada/i).first()).toBeVisible();
  if (noWindows) {
    const a = areaDeTransferencia();
    console.log(`tabela: ${JSON.stringify({ ...a, html: a.html.slice(0, 1500) })}`);
    expect(a.texto).toContain('Estojo de munição, próximo ao meio-fio');
    expect(a.html).toMatch(/<table[\s\S]*Arial/);
    // O .NET lê esta parte como texto antigo do Windows; os bytes são UTF-8, como o Word espera.
    expect(Buffer.from(a.html, 'latin1').toString('utf8')).toContain('Estojo de munição, próximo ao meio-fio');
  }
});

test('a vista em 3D aparece e fotografa', async ({ page }, teste) => {
  await criarVia(page, 'Cruzamento', { 'Largura da pista': '8,10', 'Largura da transversal': '7,00' });
  await colocar(page, 'Hatch');
  await terminar(page);
  await abrirDeMais(page, 'Ver em 3D');
  await expect(botao(page, 'Salvar foto')).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `capturas-windows/${process.env.NAVEGADOR ?? 'ensaio'}-${teste.project.name}-3d.png` });
  const foto = await baixar(page, 'Salvar foto');
  expect(foto.bytes.length).toBeGreaterThan(20_000);
});
