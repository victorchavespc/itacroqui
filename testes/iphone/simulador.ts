// Usa o site como uma pessoa usaria, tocando na tela de um iPhone simulado pela Apple. Nada de caso real aqui.
//   node testes/iphone/simulador.ts "iPhone 17" 26.5     (num Mac com Xcode e AXe; no GitHub, é o fluxo "iPhone simulado")
//   node testes/iphone/simulador.ts ensaio               (o mesmo roteiro no Chromium, em qualquer computador)
//   node testes/iphone/simulador.ts ensaio '' 3D         (só os passos com 3D no nome)
//   node testes/iphone/simulador.ts ensaio '' 1/2        (metade dos passos, um sim, um não)
// Antes, montar o site com: npx vite build
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import type { Croqui, Elemento } from '../../src/dominio/tipos.ts';
import { ensaio, iphone, type Lugar } from './aparelho.ts';
import { arquivoRecebido, avisos, cortarInternet, erros, naPagina, paginaAberta, PORTA, servidor, SIMPLES, SITE } from './pagina.ts';

const [modelo = 'ensaio', sistema = '', so = ''] = process.argv.slice(2);
const PASTA = 'capturas-iphone';
mkdirSync(PASTA, { recursive: true });

async function ate<T>(o: string, f: () => Promise<T>, limite = 15_000): Promise<NonNullable<T>> {
  const fim = Date.now() + limite;
  let erro: unknown;
  while (Date.now() < fim) {
    try {
      const v = await f();
      if (v) return v;
      erro = undefined;
    } catch (e) {
      erro = e;
    }
    await esperar(150);
  }
  throw new Error(`não apareceu: ${o}${erro instanceof Error ? ` (${erro.message.slice(0, 300)})` : ''}`);
}

function conferir(certo: boolean, oQue: string): void {
  if (!certo) throw new Error(oQue);
}

// ---------------------------------------------------------------- dedo

/** Onde a página começa na tela do aparelho. O primeiro toque descobre. */
const inicio: Lugar = { x: 0, y: 0 };
/** Toques que o simulador perdeu ou segurou demais, e foram repetidos. Num aparelho de verdade isso não existe. */
let repetidos = 0;
/** Toques que encostaram no botão e viraram clique em outro lugar: a página andou debaixo do dedo. */
let desviados = 0;

type Alvo = 'botao' | 'texto' | 'campo' | 'chave' | 'mesa';

/** Acha o alvo, rola até ele se preciso e confere se dá para tocar nele: nada na frente, nem o teclado. */
const mirar = (que: Alvo, nome: string) =>
  ate(`${que} “${nome}”`, async () => {
    const r = await naPagina(
      async (tipo: string, dito: string) => {
        const limpo = (t?: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();
        const todos = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length > 0);
        const rotulos = (e: HTMLElement) => [e.getAttribute('aria-label'), ...[...((e as HTMLInputElement).labels ?? [])].map((l) => l.innerText), (e as HTMLInputElement).placeholder].map(limpo);
        const acha = (): HTMLElement | undefined => {
          if (tipo === 'botao') {
            const bs = todos('button:not(:disabled)').map((e) => [e, limpo(e.getAttribute('aria-label')) || limpo(e.innerText)] as const);
            return (bs.find(([, t]) => t === dito) ?? bs.find(([, t]) => t.startsWith(dito)))?.[0];
          }
          if (tipo === 'texto') return todos('label, summary, a').find((e) => limpo(e.innerText) === dito);
          return todos(tipo === 'campo' ? 'input, textarea' : '[role=switch]').find((e) => rotulos(e).some((t) => t.startsWith(dito)));
        };
        const e = acha();
        if (!e) return null;
        // Com o teclado aberto, o iPhone já conta as posições a partir do que está à vista: descontar `offsetTop` erraria.
        const vv = window.visualViewport!;
        const meio = () => {
          const c = e.getBoundingClientRect();
          return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
        };
        const parado = async () => {
          for (let antes = meio(), i = 0; i < 40; i++) {
            await new Promise((ok) => setTimeout(ok, 60));
            const agora = meio();
            if (Math.hypot(agora.x - antes.x, agora.y - antes.y) < 0.5) return;
            antes = agora;
          }
        };
        await parado();
        const m = meio();
        if (m.y < 4 || m.y > vv.height - 4 || m.x < 4 || m.x > innerWidth - 4) {
          // Rola só o que o dedo rolaria: `scrollIntoView` empurra também o que está em volta.
          for (let a = e.parentElement; a; a = a.parentElement) {
            const { overflowX, overflowY } = getComputedStyle(a);
            const c = a.getBoundingClientRect();
            if (/auto|scroll/.test(overflowY)) a.scrollTop += meio().y - (c.y + c.height / 2);
            if (/auto|scroll/.test(overflowX)) a.scrollLeft += meio().x - (c.x + c.width / 2);
          }
          await parado();
        }
        const p = meio();
        const naFrente = document.elementFromPoint(p.x, p.y);
        if (!naFrente || !(e.contains(naFrente) || naFrente.closest('label')?.contains(e))) throw new Error(`coberto por ${naFrente ? `${naFrente.tagName} ${naFrente.className}` : 'algo fora da tela'}`);
        window.piloto.alvo = e.closest('label') ?? e;
        window.piloto.toques = [];
        return p;
      },
      que,
      nome,
    );
    return r;
  });
const naTela = (p: Lugar): Lugar => ({ x: p.x + inicio.x, y: p.y + inicio.y });

/** Toca e só segue se o toque virou clique no lugar certo. Toque curto que não vira clique é defeito do site. */
async function tocar(que: Alvo, nome: string): Promise<void> {
  for (let vez = 1; ; vez++) {
    const p = await mirar(que, nome);
    await aparelho.tocar(naTela(p));
    const toques = await ate(
      'o fim do toque',
      () =>
        naPagina(() => {
          const { toques: ts } = window.piloto;
          const fim = ts.find((t) => t.tipo !== 'touchstart');
          return ts.some((t) => t.tipo === 'click') || (fim && performance.now() - fim.quando > 1200) ? ts : null;
        }),
      5000,
    ).catch(() => naPagina(() => window.piloto.toques));
    if (toques.some((t) => t.tipo === 'click' && t.noAlvo)) return void (await esperar(120));
    const comeco = toques.find((t) => t.tipo === 'touchstart');
    const fim = toques.find((t) => t.tipo === 'touchend');
    const demora = comeco && fim ? Math.round(fim.quando - comeco.quando) : null;
    if (comeco?.noAlvo && toques.some((t) => t.tipo === 'click')) desviados++;
    const caso = JSON.stringify(toques.map((t) => [t.tipo, Math.round(t.x), Math.round(t.y), Math.round(t.quando), t.noAlvo]));
    console.log(`  toque em “${nome}” não virou clique (${vez}): demora ${demora} ms, mira ${Math.round(p.x)},${Math.round(p.y)}, ${caso}`);
    if (demora !== null && demora < 350 && vez >= 2) throw new Error(`o toque em “${nome}” não virou clique: ${caso}`);
    if (vez === 2) await captura('toque-perdido');
    if (vez === 6) throw new Error(`o aparelho não conseguiu tocar em “${nome}”: ${caso}`);
    repetidos++;
  }
}

async function digitar(campo: string, texto: string): Promise<void> {
  await tocar('campo', campo);
  // O iPhone põe a primeira letra em maiúscula sozinho.
  for (let vez = 1; ; vez++) {
    await ate('o cursor no campo', () =>
      naPagina(() => {
        const e = document.activeElement;
        if (!(e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement)) return false;
        e.select();
        return true;
      }),
    );
    await aparelho.digitar(texto);
    const escrito = () => naPagina(() => (document.activeElement as HTMLInputElement).value);
    if (await ate('o texto', async () => (await escrito()).toLowerCase() === texto.toLowerCase(), 4000).catch(() => false)) return;
    console.log(`  em “${campo}” ficou “${await escrito()}” (${vez})`);
    if (vez === 3) throw new Error(`digitou “${texto}” em “${campo}” e ficou “${await escrito()}”`);
    repetidos++;
  }
}

/** Lugar na tela de um ponto do desenho, em metros. */
const lugar = async (x: number, y: number) =>
  naTela(
    await naPagina(
      (px: number, py: number) => {
        const mesa = document.querySelector('.mesa')!;
        const [ox, oy, metro] = mesa.getAttribute('data-origem')!.split(' ').map(Number) as [number, number, number];
        const c = mesa.getBoundingClientRect();
        return { x: c.x + ox + px * metro, y: c.y + oy + py * metro };
      },
      x,
      y,
    ),
  );

// ---------------------------------------------------------------- o que o site fez

/** Toca no botão e devolve o arquivo que o site entregou. Imagem em branco ou preta tem uma cor só. */
async function receber(botao: string, limite = 40_000) {
  await naPagina(() => void (window.piloto.arquivos = []));
  await tocar('botao', botao);
  const r = await ate(
    `arquivo de “${botao}”`,
    () =>
      naPagina(async () => {
        const [a] = window.piloto.arquivos;
        if (!a) return null;
        await fetch('/piloto/arquivo', { method: 'POST', body: a.blob });
        const certo = { nome: a.nome, como: a.como, cores: 0, canto: 0 };
        if (a.blob.type !== 'image/png') return certo;
        const img = await createImageBitmap(a.blob);
        const t = document.createElement('canvas');
        [t.width, t.height] = [200, 200];
        const ctx = t.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 200, 200);
        const { data } = ctx.getImageData(0, 0, 200, 200);
        const cores = new Set<number>();
        for (let i = 0; i < data.length; i += 4) cores.add((data[i]! >> 4) * 65536 + (data[i + 1]! >> 4) * 256 + (data[i + 2]! >> 4));
        return { ...certo, cores: cores.size, canto: data[3]! };
      }),
    limite,
  );
  const bytes = arquivoRecebido();
  const p = bytes.indexOf('pHYs');
  const png = r.cores > 0 ? { largura: bytes.readUInt32BE(16), altura: bytes.readUInt32BE(20), dpi: p > 0 ? Math.round(bytes.readUInt32BE(p + 4) * 0.0254) : 0 } : { largura: 0, altura: 0, dpi: 0 };
  return { ...r, ...png, bytes };
}

const guardado = (): Promise<Croqui> =>
  naPagina(
    () =>
      new Promise<Croqui>((ok, erro) => {
        const p = indexedDB.open('itacroqui');
        p.onerror = () => erro(p.error);
        p.onsuccess = () => {
          const l = p.result.transaction('croquis').objectStore('croquis').get(location.hash.split('/')[2]!);
          l.onsuccess = () => {
            p.result.close();
            ok(l.result as Croqui);
          };
        };
      }),
  );
const elementos = async <T extends Elemento['tipo']>(tipo: T) => (await guardado()).elementos.filter((e): e is Extract<Elemento, { tipo: T }> => e.tipo === tipo);

let vezes = 0;
async function abrir(hash = '#/'): Promise<void> {
  const antiga = paginaAberta();
  await naPagina((endereco: string) => void setTimeout(() => location.replace(endereco), 30), `${SITE}?vez=${++vezes}${hash}`);
  await ate('a página nova', async () => paginaAberta() !== antiga, 60_000);
  await ate('o site', () => naPagina(() => !!document.querySelector('#raiz button')), 30_000);
}
const folhaAberta = () => ate('a folha', () => naPagina(() => !!document.querySelector('.mesa')?.getAttribute('data-origem')));
const vista3D = () => ate('a vista 3D', () => naPagina(() => !!document.querySelector('.cena canvas')), 30_000);

/** O espaço entre os blocos da coluna precisa ser sempre o mesmo: o Safari já abriu um vão aqui. */
async function semVaos(): Promise<void> {
  const vaos = await naPagina(() => {
    const blocos = [...document.querySelector('.opcoes')!.children].map((e) => e.getBoundingClientRect());
    return blocos.slice(1).map((c, i) => Math.round(c.top - blocos[i]!.bottom));
  });
  conferir(Math.max(...vaos) - Math.min(...vaos) <= 1, `vãos diferentes entre os blocos: ${vaos.join(', ')}`);
}

let numero = 0;
async function captura(nome: string): Promise<void> {
  await aparelho.captura(`${PASTA}/${String(++numero).padStart(2, '0')}-${nome}.png`).catch((e: unknown) => console.log(`  sem captura ${nome}: ${String(e).slice(0, 160)}`));
}

/** Se a ferramenta quebrou no passo anterior, religa o aparelho e reabre o site, para um tropeço não derrubar o resto. */
async function consertar(): Promise<void> {
  const antiga = paginaAberta();
  if (!(await aparelho.consertar())) return;
  await aparelho.abrir(`${SITE}?vez=${++vezes}`);
  await ate('o site de volta', async () => paginaAberta() !== antiga, 180_000);
}

/** Área que o dedo não rola tem de ficar parada: se rolar, o desenho sai da tela e não volta. */
async function nadaEmpurrado(): Promise<void> {
  const empurrado = await naPagina(() => {
    const presas = [...document.querySelectorAll('body, body *')].filter((e) => !(e instanceof HTMLTextAreaElement || e instanceof HTMLInputElement) && ((e.scrollTop > 0 && !/auto|scroll/.test(getComputedStyle(e).overflowY)) || (e.scrollLeft > 0 && !/auto|scroll/.test(getComputedStyle(e).overflowX))));
    const topo = document.querySelector('#raiz')?.getBoundingClientRect().top ?? 0;
    return [...presas.map((e) => `${e.tagName}.${e.className} ${e.scrollLeft},${e.scrollTop}`), ...(Math.abs(topo) > 3 ? [`o topo do site, ${topo}`] : [])];
  });
  conferir(empurrado.length === 0, `saiu do lugar: ${empurrado.join(', ')}`);
}

let ordem = 0;
const resultados: { nome: string; erro?: string }[] = [];
async function passo(nome: string, f: () => Promise<string | void>): Promise<void> {
  // O primeiro passo descobre onde a página começa na tela: sempre roda.
  const [, parte, partes] = /^(\d)\/(\d)$/.exec(so)?.map(Number) ?? [];
  if (parte && partes ? ordem++ % partes !== parte - 1 && ordem > 1 : resultados.length > 0 && !nome.includes(so)) return;
  // Se a ferramenta largou um gesto no meio, o passo recomeça uma vez: um toque pela metade não diz nada sobre o site.
  for (let vez = 1; ; vez++) {
    const quando = Date.now();
    const antes = aparelho.tropecos();
    let erro: string | undefined;
    let nota = '';
    erros.length = 0;
    try {
      await consertar();
      nota = (await f()) ?? '';
      await nadaEmpurrado();
      if (erros.length > 0) erro = `erro na página: ${erros.join(' | ').slice(0, 600)}`;
    } catch (e) {
      erro = `${e instanceof Error ? e.message : String(e)}${erros.length > 0 ? ` | na página: ${erros.join(' | ')}` : ''}`.slice(0, 900);
    }
    const largou = aparelho.tropecos() - antes;
    const deNovo = !!erro && largou > 0 && vez === 1;
    if (!deNovo) resultados.push({ nome, ...(erro ? { erro } : {}) });
    const como = deNovo ? 'DE NOVO' : erro ? 'FALHOU ' : 'certo  ';
    console.log(`${como} ${nome} (${Math.round((Date.now() - quando) / 1000)}s${largou ? `, a ferramenta largou ${largou} gestos` : ''})${nota ? `: ${nota}` : ''}${erro ? `\n       ${erro}` : ''}`);
    if (erro) await captura(`falha-${resultados.length + (deNovo ? 1 : 0)}`);
    if (!deNovo) return;
    // Dá tempo de um toque atrasado cair antes de recomeçar.
    await esperar(5000);
  }
}

// ---------------------------------------------------------------- roteiro

async function criarCruzamento(): Promise<void> {
  await abrir();
  await tocar('botao', 'Novo croqui');
  await tocar('botao', 'Via pública e trânsito');
  await tocar('botao', 'Cruzamento');
  await digitar('Largura da pista', '8,10');
  await digitar('Largura da transversal', '7,00');
  await tocar('botao', 'Usar estas medidas');
  await folhaAberta();
}
async function porSimbolo(nome: string): Promise<void> {
  await tocar('botao', 'Símbolos');
  await tocar('botao', nome);
}

servidor.listen(PORTA);
const aparelho = modelo === 'ensaio' ? await ensaio() : await iphone(modelo, sistema);
console.log(`Aparelho: ${aparelho.nome}`);

try {
  await passo('a página abre e o dedo funciona', async () => {
    // Recém-ligado, o aparelho é tão lento que o Safari desiste da página: pede de novo.
    for (let vez = 1; paginaAberta() === ''; vez++) {
      await aparelho.abrir(SIMPLES);
      await ate('a página simples', async () => paginaAberta() !== '', 90_000).catch((e: unknown) => {
        if (vez === 6) throw e;
      });
    }
    await esperar(3000);
    await captura('pagina-simples');
    const p = { x: 180, y: 300 };
    // O aparelho recém-ligado demora a aceitar toques, e o Safari mostra um balão de boas-vindas que some com o primeiro.
    const prazo = Date.now() + 480_000;
    for (let vez = 1; Date.now() < prazo; vez++) {
      await naPagina(() => void (window.piloto.toques = []));
      await aparelho.tocar(p).catch((e: unknown) => console.log(`  ${String(e).slice(0, 300)}`));
      await esperar(1000);
      const ts = await naPagina(() => window.piloto.toques);
      const [t] = ts;
      if (t && ts.some((u) => u.tipo === 'click')) {
        Object.assign(inicio, { x: p.x - Math.round(t.x), y: p.y - Math.round(t.y) });
        return `${await naPagina(() => `${navigator.userAgent}, página ${innerWidth}x${innerHeight}`)}, começa em ${inicio.x},${inicio.y}`;
      }
      console.log(`  toque ${vez}: ${JSON.stringify(ts.map((u) => [u.tipo, u.x, u.y, Math.round(u.quando)]))}`);
    }
    throw new Error('nenhum toque virou clique nem na página simples');
  });

  if (resultados[0]!.erro) throw new Error('sem toque na página simples não há como testar o site');

  await passo('tela inicial', async () => {
    await abrir();
    await captura('inicio');
  });

  await passo('cruzamento: digitar as medidas, pôr um hatch, tombar e pintar', async () => {
    await criarCruzamento();
    await porSimbolo('Hatch');
    await captura('hatch');
    await tocar('botao', 'Editar');
    await tocar('botao', 'Tombado sobre o lado direito');
    await tocar('botao', 'Vermelha');
    await captura('editar');
    const e = await ate('o hatch tombado e vermelho', async () => (await elementos('simbolo')).find((s) => s.simbolo === 'hatch-tombado-direito' && s.cor === 'vermelho'));
    conferir(e.etiqueta?.texto === 'V1', 'a etiqueta V1 não entrou');
    const [v] = await elementos('via');
    const { largura } = v!.medidas as { largura?: { tipo: string; valor: number; casas: number } };
    conferir(largura?.tipo === 'aferida' && largura.valor === 8.1 && largura.casas === 2, `medida guardada: ${JSON.stringify(v!.medidas)}`);
    await tocar('botao', 'Pronto');
  });

  await passo('com o teclado aberto, o campo em uso fica à vista e o desenho não sai do lugar', async () => {
    const livre = () => naPagina(() => Math.round(window.visualViewport!.height));
    const aVista = () =>
      naPagina(() => {
        const e = document.activeElement;
        const c = e?.closest('.conteudo')?.getBoundingClientRect();
        if (!e || !c) return 'nenhum campo em uso';
        const [r, vv] = [(e.matches('[type=radio], [type=checkbox]') ? (e.closest('label') ?? e) : e).getBoundingClientRect(), window.visualViewport!];
        const [de, ate] = [Math.max(c.top, 0), Math.min(c.bottom, vv.height)];
        const nome = ((e as HTMLInputElement).labels?.[0]?.innerText ?? '').trim();
        return `${nome}: ${r.top >= de - 1 && r.bottom <= ate + 1 ? 'à vista' : `escondido, ${Math.round(r.top)} a ${Math.round(r.bottom)} em ${Math.round(de)} a ${Math.round(ate)}`}`;
      });
    await criarCruzamento();
    const [v] = await elementos('via');
    await aparelho.tocar(await lugar(v!.x + 6, v!.y));
    await tocar('botao', 'Editar');
    const antes = await livre();
    await tocar('campo', 'Largura da pista');
    await esperar(1500);
    await captura('teclado-aberto');
    const notas = [`tela livre de ${antes} para ${await livre()}`, await aVista()];
    conferir(!notas[1]!.startsWith('nenhum'), notas.join('; '));
    // A tecla para nas listas, que o iPhone abre de outro jeito; antes disso, já passou por campos de fora da tela.
    for (let i = 0; i < 14 && notas.at(-1) !== notas.at(-2) && !notas.at(-1)!.startsWith('nenhum'); i++) {
      await aparelho.proximoCampo();
      await esperar(600);
      notas.push(await aVista());
    }
    await captura('teclado-pulando');
    await nadaEmpurrado();
    // O último campo do painel: aparece quando se rola até ele, e o teclado sobe por cima. Várias vezes, porque o iPhone nem
    // sempre faz as coisas na mesma ordem.
    for (let vez = 1; vez <= 4; vez++) {
      await naPagina(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        for (const c of document.querySelectorAll('.conteudo')) c.scrollTop = 0;
        window.piloto.tela = [];
      });
      await ate('o teclado fechado', async () => Math.abs((await livre()) - antes) < 3);
      await tocar('campo', 'Giro');
      await esperar(1500);
      const nota = await aVista();
      notas.push(nota.includes('escondido') ? `${nota} [${(await naPagina(() => window.piloto.tela)).join(' | ')}]` : nota);
      if (vez === 1 || nota.includes('escondido')) await captura('teclado-ultimo-campo');
      await nadaEmpurrado();
    }
    conferir(!notas.some((n) => n.includes('escondido')) && notas.at(-1)!.startsWith('Giro'), notas.join('; '));
    await tocar('botao', 'Pronto');
    await ate('a tela inteira de volta', async () => Math.abs((await livre()) - antes) < 3);
    return notas.join('; ');
  });

  await passo('arrastar com o dedo', async () => {
    await criarCruzamento();
    await porSimbolo('Carro');
    await tocar('botao', 'Pronto');
    const antes = await ate('o carro', async () => (await elementos('simbolo'))[0]);
    await esperar(600);
    await aparelho.arrastar(await lugar(antes.x, antes.y), await lugar(antes.x + 4, antes.y + 3));
    const depois = await ate('o carro no lugar novo', async () => {
      const [s] = await elementos('simbolo');
      return Math.hypot(s!.x - antes.x, s!.y - antes.y) > 2 ? s : null;
    });
    await captura('arrastado');
    return `andou ${(depois.x - antes.x).toFixed(2)} m e ${(depois.y - antes.y).toFixed(2)} m`;
  });

  await passo('aproximar com dois dedos', async () => {
    const escala = () => naPagina(() => Number(document.querySelector('.mesa')!.getAttribute('data-origem')!.split(' ')[2]));
    await criarCruzamento();
    const antes = await escala();
    await aparelho.pinca(await lugar(0, 0), 40, 2);
    await esperar(500);
    const depois = await escala();
    await captura('aproximado');
    conferir(depois > antes * 1.3, `a escala foi de ${antes} para ${depois}`);
    const zoom = await naPagina(() => window.visualViewport?.scale ?? 1);
    conferir(Math.abs(zoom - 1) < 0.01, `o Safari aproximou a página inteira: ${zoom}`);
  });

  await passo('exportar: três estilos, transparente, alta definição e PDF', async () => {
    await criarCruzamento();
    await porSimbolo('Carro');
    await tocar('botao', 'Pronto');
    await tocar('botao', 'Exportar');
    await captura('exportar');
    await semVaos();
    const notas: string[] = [];
    for (const [estilo, arquivo] of [['Técnico', 'tecnico'], ['Realista', 'realista'], ['À mão', 'mao']] as const) {
      await tocar('texto', estilo);
      const f = await receber('Salvar PNG');
      writeFileSync(`${PASTA}/saida-${arquivo}.png`, f.bytes);
      conferir(f.largura === 1890 && f.dpi === 300 && f.cores > 4, `${estilo}: ${f.largura} pontos, ${f.dpi} dpi, ${f.cores} cores`);
      notas.push(`${estilo} ${Math.round(f.bytes.length / 1024)} kB ${f.como}`);
    }
    await tocar('chave', 'Fundo transparente');
    conferir((await receber('Salvar PNG')).canto === 0, 'o fundo não ficou transparente');
    await tocar('chave', 'Alta definição');
    const a = await receber('Salvar PNG', 90_000);
    conferir(a.largura > 3000 && Math.abs((a.largura / a.dpi) * 25.4 - 160) < 1 && a.cores > 4, `alta definição: ${a.largura} pontos, ${a.dpi} dpi, ${a.cores} cores`);
    const pdf = await receber('Salvar PDF', 60_000);
    writeFileSync(`${PASTA}/saida.pdf`, pdf.bytes);
    conferir(pdf.bytes.subarray(0, 5).toString() === '%PDF-' && pdf.bytes.length > 20_000, 'o PDF saiu errado');
    return `${notas.join(', ')}, alta ${a.largura}x${a.altura}, PDF ${Math.round(pdf.bytes.length / 1024)} kB`;
  });

  await passo('copiar a imagem', async () => {
    await criarCruzamento();
    await tocar('botao', 'Exportar');
    await tocar('botao', 'Copiar imagem');
    await ate('o aviso de imagem copiada', () => naPagina(() => /Imagem copiada/.test(document.body.innerText)));
  });

  await passo('arquivo .croqui', async () => {
    await criarCruzamento();
    await tocar('botao', 'Exportar');
    const f = await receber('Salvar arquivo .croqui');
    conferir(f.nome.endsWith('.croqui') && f.bytes.subarray(0, 2).toString() === 'PK', `veio ${f.nome}`);
    return `${f.nome}, ${f.como}`;
  });

  await passo('buscar símbolo pelo teclado', async () => {
    await criarCruzamento();
    await tocar('botao', 'Símbolos');
    await digitar('Buscar símbolo', 'arvore');
    await captura('busca');
    await tocar('botao', 'Árvore');
    await tocar('botao', 'Pronto');
    await ate('a árvore no desenho', async () => (await elementos('simbolo')).length === 1);
  });

  await passo('escrever a descrição do vestígio', async () => {
    await criarCruzamento();
    await tocar('botao', 'Vestígio');
    await tocar('botao', 'Estojo');
    await tocar('botao', 'Editar');
    await digitar('Descrição na legenda', 'Estojo na pista');
    await captura('descricao');
    await tocar('botao', 'Pronto');
    const e = await ate('a descrição guardada', async () => (await guardado()).elementos.find((x) => 'descricao' in x && /pista/i.test(String(x.descricao))));
    return `ficou “${'descricao' in e ? e.descricao : ''}”`;
  });

  await passo('vista em 3D: aparece, gira com o dedo e fotografa em todos os tamanhos', async () => {
    await criarCruzamento();
    await porSimbolo('Ônibus');
    await tocar('botao', 'Pronto');
    await tocar('botao', 'Mais');
    await tocar('botao', 'Ver em 3D');
    await vista3D();
    await esperar(1200);
    await captura('3d');
    const primeira = await receber('Salvar foto');
    const m = naTela(
      await naPagina(() => {
        const c = document.querySelector('.cena canvas')!.getBoundingClientRect();
        return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
      }),
    );
    await aparelho.arrastar(m, { x: m.x + 110, y: m.y + 20 });
    await esperar(500);
    await captura('3d-girado');
    conferir(!(await receber('Salvar foto')).bytes.equals(primeira.bytes), 'a vista não girou com o dedo');
    await tocar('botao', 'De quem dirige');
    await esperar(500);
    await captura('3d-de-quem-dirige');
    await tocar('botao', 'Ajustes da vista e da foto');
    const notas: string[] = [];
    for (const [tamanho, l, h] of [['Full HD', 1920, 1080], ['4K', 3840, 2160], ['A4 deitado', 3508, 2480]] as const) {
      await tocar('texto', tamanho);
      const f = await receber('Salvar foto', 90_000);
      if (tamanho === '4K') writeFileSync(`${PASTA}/saida-3d-4k.png`, f.bytes);
      conferir(f.largura === l && f.altura === h && f.cores > 8, `${tamanho}: ${f.largura}x${f.altura}, ${f.cores} cores`);
      notas.push(`${tamanho} ${f.cores} cores`);
    }
    return notas.join(', ');
  });

  for (const fase of [1, 2]) {
    await passo(`croqui salvo na fase ${fase} abre igual`, async () => {
      const antigo = JSON.parse(readFileSync(`testes/exemplos/croqui-da-fase-${fase}.json`, 'utf8')) as Croqui;
      await abrir();
      await naPagina(
        (novo: Croqui) =>
          new Promise<void>((ok, erro) => {
            const p = indexedDB.open('itacroqui');
            p.onerror = () => erro(p.error);
            p.onsuccess = () => {
              const tx = p.result.transaction('croquis', 'readwrite');
              tx.objectStore('croquis').put(novo);
              tx.oncomplete = () => {
                p.result.close();
                ok();
              };
            };
          }),
        antigo,
      );
      await abrir(`#/croqui/${antigo.id}`);
      await folhaAberta();
      await esperar(800);
      await captura(`fase-${fase}`);
      await tocar('botao', 'Exportar');
      const f = await receber('Salvar PNG');
      writeFileSync(`${PASTA}/saida-fase-${fase}.png`, f.bytes);
      conferir(f.cores > 4, 'a imagem saiu vazia');
      await semVaos();
    });
  }

  await passo('sem internet: abre, desenha, exporta e mostra o 3D', async () => {
    await abrir();
    await ate('a cópia para uso sem internet', () => naPagina(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'), 40_000);
    cortarInternet(true);
    conferir(!(await fetch(SITE).then((r) => r.ok, () => false)), 'o site continuou no ar');
    await criarCruzamento();
    await porSimbolo('Picape');
    await tocar('botao', 'Pronto');
    await tocar('botao', 'Mais');
    await tocar('botao', 'Ver em 3D');
    await vista3D();
    await esperar(800);
    await captura('sem-internet-3d');
    await tocar('botao', 'Voltar');
    await tocar('botao', 'Exportar');
    conferir((await receber('Salvar PNG')).largura === 1890, 'a imagem saiu errada');
  });
  cortarInternet(false);

  await passo('aparência escura do aparelho', async () => {
    await aparelho.aparencia('dark');
    await abrir();
    await captura('escuro-inicio');
    await criarCruzamento();
    await captura('escuro-editor');
    await aparelho.aparencia('light');
  });

  // Aqui ninguém segura o arquivo, para ver o que o próprio iPhone mostra.
  let exportar = '';
  for (const [botao, nome] of [['Salvar PNG', 'png'], ['Salvar PDF', 'pdf'], ['Compartilhar', 'compartilhar']] as const) {
    if (botao === 'Compartilhar' && modelo === 'ensaio') continue;
    await passo(`o que o iPhone mostra em “${botao}”`, async () => {
      if (!exportar) {
        await criarCruzamento();
        exportar = await naPagina(() => `${location.hash}/exportar`);
      }
      const antiga = paginaAberta();
      await aparelho.fecharNavegador().catch(() => {});
      await aparelho.abrir(`${SITE}?vez=${++vezes}&de-verdade${exportar}`);
      await ate('a página nova', async () => paginaAberta() !== antiga, 90_000);
      // O toque que a ferramenta larga não chega à página: repete até o site entregar o arquivo.
      avisos.length = 0;
      for (let vez = 1; avisos.length === 0; vez++) {
        conferir(vez <= 4, `tocou ${vez - 1} vezes e o site não entregou nada`);
        await ate('o botão livre', () => naPagina(() => !document.querySelector('.botoes-de-saida button:disabled')));
        await aparelho.tocar(naTela(await mirar('botao', botao)));
        await ate('o arquivo', async () => avisos.length > 0, 12_000).catch(() => repetidos++);
      }
      await esperar(3000);
      await captura(`ao-tocar-${nome}`);
      await esperar(4000);
      await captura(`depois-de-tocar-${nome}`);
      const escrito = await aparelho.escrito().catch((e: unknown) => String(e));
      writeFileSync(`${PASTA}/ao-tocar-${nome}.txt`, escrito);
      // Antes de fechar o navegador, que também cancela o menu.
      const entregue = avisos.map((a) => `${a.como}: ${a.nome}`).join('; ');
      const tapada = paginaAberta();
      await aparelho.fecharNavegador().catch(() => {});
      await aparelho.abrir(`${SITE}?vez=${++vezes}`);
      await ate('o site de volta', async () => paginaAberta() !== tapada, 90_000);
      const esperado = nome === 'png' || modelo === 'ensaio' ? /^baixado/ : nome === 'pdf' ? /^pelo menu: .*application\/pdf/ : /^pelo menu: .*image\/png/;
      conferir(esperado.test(entregue) && !entregue.includes('recusado'), entregue);
      return [entregue, ...new Set(escrito.match(/Do you want to download[^"]*|(Deseja|Quer|Você quer)[^"]*|Save to Files|Salvar em Arquivos|Save Image|Salvar Imagem|AirDrop|Download|Baixar|Transferir|Copiar?y?/g) ?? [])].join(', ');
    });
  }

  await passo('entrar e sair do 3D dez vezes não esgota a memória de vídeo', async () => {
    await criarCruzamento();
    for (let i = 0; i < 10; i++) {
      if (i > 0) await tocar('botao', 'Voltar');
      await tocar('botao', 'Mais');
      await tocar('botao', 'Ver em 3D');
      await vista3D();
    }
    const { cores } = await receber('Salvar foto');
    conferir(cores > 8, `a última vista saiu com ${cores} cores`);
  });
} finally {
  await aparelho.fechar().catch(() => {});
  servidor.close();
}
const certos = resultados.filter((r) => !r.erro).length;
console.log(`\n${certos} de ${resultados.length} certos em ${aparelho.nome}. Toques repetidos: ${repetidos}, cliques que caíram noutro lugar: ${desviados}`);
process.exit(certos === resultados.length ? 0 : 1);
