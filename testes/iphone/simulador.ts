// Usa o site no Safari de um iPhone simulado pela Apple, com toque e teclado de verdade.
// Só roda num Mac com Xcode: no GitHub, é o fluxo "iPhone simulado". Nada de caso real aqui.
//   node testes/iphone/simulador.ts "iPhone 17" 26.5
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import type { Croqui, Elemento } from '../../src/dominio/tipos.ts';

const [aparelho = 'iPhone 17', sistema = ''] = process.argv.slice(2);
const SITE = 'http://localhost:4173/';
const PASTA = 'capturas-iphone';
const PORTA = 5599;
mkdirSync(PASTA, { recursive: true });

// ---------------------------------------------------------------- aparelho e site

const simctl = (...a: string[]): string => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });

function acharAparelho(): { udid: string; nome: string } {
  const { devices } = JSON.parse(simctl('list', 'devices', 'available', '-j')) as { devices: Record<string, { name: string; udid: string }[]> };
  const versao = (chave: string) => /iOS-(\d+)-(\d+)/.exec(chave)?.slice(1).join('.') ?? '';
  const lista = Object.entries(devices).flatMap(([chave, ds]) => ds.map((d) => ({ udid: d.udid, nome: `${d.name}, iOS ${versao(chave)}`, modelo: d.name, versao: versao(chave) })));
  const achado = lista.find((d) => d.modelo === aparelho && d.versao.startsWith(sistema));
  if (!achado) throw new Error(`Não há ${aparelho} com iOS ${sistema}. Há: ${lista.map((d) => d.nome).join('; ')}`);
  return achado;
}

const noAr = async (endereco: string): Promise<boolean> => fetch(endereco).then((r) => r.ok, () => false);

async function abrirSite(): Promise<ChildProcess> {
  const servidor = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort'], { stdio: 'inherit' });
  for (let i = 0; i < 60 && !(await noAr(SITE)); i++) await esperar(500);
  return servidor;
}

// ---------------------------------------------------------------- Safari

interface Peca {
  'element-6066-11e4-a52e-4f735466cecf': string;
}
let sessao = '';

async function pedir<T>(metodo: 'GET' | 'POST' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`http://localhost:${PORTA}${caminho}`, {
    method: metodo,
    ...(metodo === 'POST' ? { body: JSON.stringify(corpo ?? {}), headers: { 'content-type': 'application/json' } } : {}),
    signal: AbortSignal.timeout(180_000),
  });
  const { value } = (await r.json()) as { value: T & { error?: string; message?: string } };
  if (!r.ok) throw new Error(`${caminho}: ${value.error} ${value.message}`);
  return value;
}
const safari = <T = null>(caminho: string, corpo?: unknown): Promise<T> => pedir<T>('POST', `/session/${sessao}${caminho}`, corpo);

/** Roda na página e espera a promessa. */
async function naPagina<T, A extends unknown[]>(f: (...a: A) => T | Promise<T>, ...a: A): Promise<T> {
  const script = `const pronto = arguments[arguments.length - 1]; const a = [...arguments].slice(0, -1);
    Promise.resolve().then(() => (${f.toString()})(...a)).then((v) => pronto({ v }), (e) => pronto({ e: String(e && e.stack || e) }));`;
  const r = await safari<{ v?: T; e?: string }>('/execute/async', { script, args: a });
  if (r?.e) throw new Error(r.e);
  return r?.v as T;
}

async function ate<T>(o: string, f: () => Promise<T>, limite = 15_000): Promise<NonNullable<T>> {
  const fim = Date.now() + limite;
  let erro: unknown;
  while (Date.now() < fim) {
    try {
      const v = await f();
      if (v) return v;
    } catch (e) {
      erro = e;
    }
    await esperar(200);
  }
  throw new Error(`não apareceu: ${o}${erro ? ` (${String(erro).slice(0, 300)})` : ''}`);
}

type Alvo = 'botao' | 'texto' | 'campo' | 'chave';

const procurar = (que: Alvo, nome: string): Promise<Peca | null> =>
  safari<Peca | null>('/execute/sync', {
    script: `const [que, nome] = arguments;
      const limpo = (t) => (t || '').replace(/\\s+/g, ' ').trim();
      const visivel = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0; };
      const dito = (e) => limpo(e.getAttribute('aria-label')) || limpo(e.innerText);
      const todos = (s) => [...document.querySelectorAll(s)].filter(visivel);
      if (que === 'botao') return todos('button').find((e) => dito(e) === nome) || todos('button').find((e) => dito(e).startsWith(nome)) || null;
      if (que === 'texto') return todos('label, summary, a').find((e) => limpo(e.innerText) === nome) || null;
      if (que === 'campo') return todos('input, textarea').find((e) => [e.getAttribute('aria-label'), e.placeholder, ...[...(e.labels || [])].map((l) => l.innerText)].some((t) => limpo(t).startsWith(nome))) || null;
      return todos('[role=switch]').find((e) => [e.getAttribute('aria-label'), ...[...(e.labels || [])].map((l) => l.innerText)].some((t) => limpo(t).startsWith(nome))) || null;`,
    args: [que, nome],
  });
const achar = (que: Alvo, nome: string): Promise<Peca> => ate(`${que} “${nome}”`, () => procurar(que, nome));

const idDe = (p: Peca): string => p['element-6066-11e4-a52e-4f735466cecf'];
/** Toque de verdade: o Safari rola a tela até o botão e simula o dedo. */
async function tocar(que: Alvo, nome: string): Promise<void> {
  await safari(`/element/${idDe(await achar(que, nome))}/click`);
  await esperar(250);
}
async function digitar(campo: string, texto: string): Promise<void> {
  const p = await achar('campo', campo);
  await safari(`/element/${idDe(p)}/clear`).catch(() => null);
  await safari(`/element/${idDe(p)}/value`, { text: texto });
  await esperar(150);
}

const dedo = (id: string, pontos: { x: number; y: number }[]) => ({
  type: 'pointer',
  id,
  parameters: { pointerType: 'touch' },
  actions: [
    { type: 'pointerMove', duration: 0, x: Math.round(pontos[0]!.x), y: Math.round(pontos[0]!.y) },
    { type: 'pointerDown', button: 0 },
    ...pontos.slice(1).map((p) => ({ type: 'pointerMove', duration: 40, x: Math.round(p.x), y: Math.round(p.y) })),
    { type: 'pointerUp', button: 0 },
  ],
});
const caminho = (a: { x: number; y: number }, b: { x: number; y: number }, n = 10) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
const gesto = (...dedos: ReturnType<typeof dedo>[]) => safari('/actions', { actions: dedos });

/** Lugar na tela de um ponto do desenho, em metros. */
const lugar = (x: number, y: number) =>
  naPagina(
    (px: number, py: number) => {
      const mesa = document.querySelector('.mesa')!;
      const [ox, oy, metro] = mesa.getAttribute('data-origem')!.split(' ').map(Number) as [number, number, number];
      const c = mesa.getBoundingClientRect();
      return { x: c.x + ox + px * metro, y: c.y + oy + py * metro };
    },
    x,
    y,
  );

// ---------------------------------------------------------------- o que o site fez

interface Vigia {
  erros: string[];
  arquivos: { nome: string; blob: Blob; como: string }[];
}

/** Guarda os erros e os arquivos que o site entrega. Precisa ser posto de novo a cada página aberta. */
function porVigia(): void {
  const w = window as unknown as { vigia?: Vigia };
  if (w.vigia) return;
  const vigia: Vigia = { erros: [], arquivos: [] };
  w.vigia = vigia;
  addEventListener('error', (e) => vigia.erros.push(e.message));
  addEventListener('unhandledrejection', (e) => vigia.erros.push(String(e.reason)));
  const antes = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    vigia.erros.push(a.map(String).join(' '));
    antes(...a);
  };
  const blobs = new Map<string, Blob>();
  const criar = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b: Blob) => {
    const u = criar(b);
    blobs.set(u, b);
    return u;
  };
  const clicar = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download && blobs.has(this.href)) vigia.arquivos.push({ nome: this.download, blob: blobs.get(this.href)!, como: 'baixado' });
    else clicar.call(this);
  };
  navigator.share = (d?: ShareData) => {
    for (const f of d?.files ?? []) vigia.arquivos.push({ nome: f.name, blob: f, como: 'compartilhado' });
    return Promise.resolve();
  };
}

interface Arquivo {
  nome: string;
  como: string;
  bytes: Buffer;
}

/** Toca no botão e devolve o arquivo que o site entregou. */
async function receber(botao: string, limite = 40_000): Promise<Arquivo> {
  await naPagina(() => {
    (window as unknown as { vigia: Vigia }).vigia.arquivos.length = 0;
  });
  await tocar('botao', botao);
  const r = await ate(
    `arquivo de “${botao}”`,
    () =>
      naPagina(async () => {
        const [a] = (window as unknown as { vigia: Vigia }).vigia.arquivos;
        if (!a) return null;
        const url = await new Promise<string>((ok, erro) => {
          const l = new FileReader();
          l.onload = () => ok(l.result as string);
          l.onerror = () => erro(l.error);
          l.readAsDataURL(a.blob);
        });
        return { nome: a.nome, como: a.como, dados: url.slice(url.indexOf(',') + 1) };
      }),
    limite,
  );
  return { nome: r.nome, como: r.como, bytes: Buffer.from(r.dados, 'base64') };
}

const lerPng = (b: Buffer) => {
  const p = b.indexOf('pHYs');
  return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), dpi: p > 0 ? Math.round(b.readUInt32BE(p + 4) * 0.0254) : 0 };
};

/** Quantas cores há na imagem e se o canto é transparente. Imagem em branco ou preta tem uma cor só. */
const olhar = (b: Buffer) =>
  naPagina(async (dados: string) => {
    const img = await createImageBitmap(new Blob([Uint8Array.from(atob(dados), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const t = document.createElement('canvas');
    [t.width, t.height] = [200, 200];
    const ctx = t.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 200, 200);
    const { data } = ctx.getImageData(0, 0, 200, 200);
    const cores = new Set<number>();
    for (let i = 0; i < data.length; i += 4) cores.add((data[i]! >> 4) * 65536 + (data[i + 1]! >> 4) * 256 + (data[i + 2]! >> 4));
    return { cores: cores.size, canto: data[3]! };
  }, b.toString('base64'));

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

const pronta = () => naPagina(() => !!document.querySelector('#raiz button'));

async function abrir(hash = '#/'): Promise<void> {
  // Passa por uma página vazia: mudar só o # não abriria o site de novo.
  await safari('/url', { url: 'about:blank' });
  await safari('/url', { url: SITE + hash });
  await ate('o site', pronta, 30_000);
  await naPagina(porVigia);
}

let numero = 0;
async function captura(nome: string): Promise<void> {
  const arquivo = `${PASTA}/${String(++numero).padStart(2, '0')}-${nome}.png`;
  try {
    simctl('io', udid, 'screenshot', arquivo);
  } catch (e) {
    console.log(`  sem captura ${nome}: ${String(e).slice(0, 120)}`);
  }
}

function conferir(certo: boolean, oQue: string): void {
  if (!certo) throw new Error(oQue);
}

const resultados: { nome: string; erro?: string; s: number }[] = [];
async function passo(nome: string, f: () => Promise<string | void>): Promise<void> {
  const inicio = Date.now();
  let erro: string | undefined;
  let nota = '';
  try {
    nota = (await f()) ?? '';
    const erros = await naPagina(() => (window as unknown as { vigia?: Vigia }).vigia?.erros ?? []);
    if (erros.length > 0) erro = `erro na página: ${erros.join(' | ').slice(0, 600)}`;
  } catch (e) {
    erro = String(e instanceof Error ? e.message : e).slice(0, 900);
  }
  const s = Math.round((Date.now() - inicio) / 1000);
  resultados.push({ nome, s, ...(erro ? { erro } : {}) });
  console.log(`${erro ? 'FALHOU' : 'certo '} ${nome} (${s}s)${nota ? `: ${nota}` : ''}${erro ? `\n       ${erro}` : ''}`);
  if (erro) await captura(`falha-${resultados.length}`);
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
  await ate('a folha', () => naPagina(() => !!document.querySelector('.mesa')?.getAttribute('data-origem')));
}
async function porSimbolo(nome: string): Promise<void> {
  await tocar('botao', 'Símbolos');
  await tocar('botao', nome);
}

/** Na primeira vez o Safari demora a abrir, e o safaridriver desiste antes. Abre antes e tenta de novo. */
async function comecar(): Promise<{ sessionId: string; capabilities: Record<string, unknown> }> {
  for (let vez = 1; ; vez++) {
    try {
      return await pedir('POST', '/session', {
        capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': udid } },
      });
    } catch (e) {
      console.log(`Safari não respondeu (${vez}): ${String(e).slice(0, 400)}`);
      await captura(`safari-nao-respondeu-${vez}`);
      if (vez === 5) throw e;
      await esperar(5000);
    }
  }
}

const { udid, nome } = acharAparelho();
console.log(`Aparelho: ${nome}`);
try {
  simctl('boot', udid);
} catch {
  // Já estava ligado.
}
simctl('bootstatus', udid, '-b');
let servidor = await abrirSite();
// O iPhone simulado recém-ligado passa minutos arrumando a casa e recusa pedidos.
await ate(
  'o Safari',
  async () => {
    const inicio = Date.now();
    simctl('openurl', udid, SITE);
    console.log(`Safari aberto em ${Math.round((Date.now() - inicio) / 1000)}s`);
    return true;
  },
  480_000,
);
await esperar(15_000);
await captura('safari-aberto');
const motorista = spawn('safaridriver', ['-p', String(PORTA)], { stdio: 'inherit' });
await ate('o safaridriver', () => noAr(`http://localhost:${PORTA}/status`), 30_000);

let falhou = true;
try {
  const { sessionId, capabilities } = await comecar();
  sessao = sessionId;
  console.log(JSON.stringify(capabilities));
  await safari('/timeouts', { script: 120_000, pageLoad: 120_000 });

  await passo('abre e mostra a tela inicial', async () => {
    await abrir();
    await captura('inicio');
    return naPagina(() => `${navigator.userAgent} | tela ${innerWidth}x${innerHeight} | versão ${document.querySelector('footer')?.innerText.replace(/\s+/g, ' ')}`);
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
    conferir(JSON.stringify(v!.medidas.largura) === JSON.stringify({ tipo: 'aferida', valor: 8.1, casas: 2 }), `medida guardada: ${JSON.stringify(v!.medidas)}`);
    await tocar('botao', 'Pronto');
  });

  await passo('arrastar com o dedo', async () => {
    await criarCruzamento();
    await porSimbolo('Carro');
    await tocar('botao', 'Pronto');
    const [antes] = await ate('o carro', async () => {
      const l = await elementos('simbolo');
      return l.length === 1 ? l : null;
    });
    await esperar(600);
    await gesto(dedo('dedo', caminho(await lugar(antes!.x, antes!.y), await lugar(antes!.x + 4, antes!.y + 3))));
    const [depois] = await ate('o carro no lugar novo', async () => {
      const l = await elementos('simbolo');
      return Math.hypot(l[0]!.x - antes!.x, l[0]!.y - antes!.y) > 2 ? l : null;
    });
    await captura('arrastado');
    return `andou ${(depois!.x - antes!.x).toFixed(2)} m e ${(depois!.y - antes!.y).toFixed(2)} m`;
  });

  await passo('aproximar com dois dedos', async () => {
    const escala = () => naPagina(() => Number(document.querySelector('.mesa')!.getAttribute('data-origem')!.split(' ')[2]));
    const antes = await escala();
    const c = await lugar(0, 0);
    await gesto(dedo('um', caminho({ x: c.x - 25, y: c.y }, { x: c.x - 110, y: c.y })), dedo('dois', caminho({ x: c.x + 25, y: c.y }, { x: c.x + 110, y: c.y })));
    await esperar(400);
    const depois = await escala();
    await captura('aproximado');
    conferir(depois > antes * 1.3, `a escala foi de ${antes} para ${depois}`);
    const zoom = await naPagina(() => window.visualViewport?.scale ?? 1);
    conferir(Math.abs(zoom - 1) < 0.01, `o Safari aproximou a página inteira: ${zoom}`);
  });

  await passo('exportar: três estilos, transparente, alta definição e PDF', async () => {
    await tocar('botao', 'Exportar');
    await captura('exportar');
    const notas: string[] = [];
    for (const [estilo, arquivo] of [['Técnico', 'tecnico'], ['Realista', 'realista'], ['À mão', 'mao']] as const) {
      await tocar('texto', estilo);
      const png = await receber('Salvar PNG');
      writeFileSync(`${PASTA}/saida-${arquivo}.png`, png.bytes);
      const { largura, dpi } = lerPng(png.bytes);
      const { cores } = await olhar(png.bytes);
      conferir(largura === 1890 && dpi === 300 && cores > 4, `${estilo}: ${largura} pontos, ${dpi} dpi, ${cores} cores`);
      notas.push(`${estilo} ${Math.round(png.bytes.length / 1024)} kB`);
    }
    await tocar('chave', 'Fundo transparente');
    conferir((await olhar((await receber('Salvar PNG')).bytes)).canto === 0, 'o fundo não ficou transparente');
    await tocar('chave', 'Alta definição');
    const alta = await receber('Salvar PNG', 90_000);
    const a = lerPng(alta.bytes);
    conferir(a.largura > 3000 && Math.abs((a.largura / a.dpi) * 25.4 - 160) < 1, `alta definição: ${JSON.stringify(a)}`);
    conferir((await olhar(alta.bytes)).cores > 4, 'a imagem em alta definição saiu vazia');
    const pdf = await receber('Salvar PDF', 60_000);
    writeFileSync(`${PASTA}/saida.pdf`, pdf.bytes);
    conferir(pdf.bytes.subarray(0, 8).toString() === '%PDF-1.4' && pdf.bytes.length > 20_000, 'o PDF saiu errado');
    return `${notas.join(', ')}, alta ${a.largura}x${a.altura}, PDF ${Math.round(pdf.bytes.length / 1024)} kB`;
  });

  await passo('copiar a imagem', async () => {
    await tocar('botao', 'Copiar imagem');
    await ate('o aviso de imagem copiada', () => naPagina(() => /Imagem copiada/.test(document.body.innerText)));
  });

  await passo('arquivo .croqui', async () => {
    const f = await receber('Salvar arquivo .croqui');
    conferir(f.nome.endsWith('.croqui') && f.bytes.subarray(0, 2).toString() === 'PK', `veio ${f.nome}`);
    return `${f.nome}, ${f.como}`;
  });

  await passo('vista em 3D: aparece, gira com o dedo e fotografa em todos os tamanhos', async () => {
    await criarCruzamento();
    for (const s of ['Ônibus', 'Árvore']) {
      await tocar('botao', 'Símbolos');
      await digitar('Buscar símbolo', s);
      await tocar('botao', s);
      await tocar('botao', 'Pronto');
    }
    await tocar('botao', 'Mais');
    await tocar('botao', 'Ver em 3D');
    await ate('a vista 3D', () => naPagina(() => !!document.querySelector('.cena canvas')), 30_000);
    await esperar(1200);
    await captura('3d');
    const primeira = await receber('Salvar foto');
    const meio = await naPagina(() => {
      const c = document.querySelector('.cena canvas')!.getBoundingClientRect();
      return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
    });
    await gesto(dedo('dedo', caminho(meio, { x: meio.x + 110, y: meio.y + 20 })));
    await esperar(500);
    await captura('3d-girado');
    const girada = await receber('Salvar foto');
    conferir(!girada.bytes.equals(primeira.bytes), 'a vista não girou com o dedo');
    await tocar('botao', 'De quem dirige');
    await esperar(500);
    await captura('3d-de-quem-dirige');
    await tocar('botao', 'Ajustes da vista e da foto');
    const notas: string[] = [];
    for (const [tamanho, l, h] of [['Full HD', 1920, 1080], ['4K', 3840, 2160], ['A4 deitado', 3508, 2480]] as const) {
      await tocar('texto', tamanho);
      const foto = await receber('Salvar foto', 90_000);
      if (tamanho === '4K') writeFileSync(`${PASTA}/saida-3d-4k.png`, foto.bytes);
      const p = lerPng(foto.bytes);
      const { cores } = await olhar(foto.bytes);
      conferir(p.largura === l && p.altura === h && cores > 8, `${tamanho}: ${JSON.stringify(p)}, ${cores} cores`);
      notas.push(`${tamanho} ${cores} cores`);
    }
    return notas.join(', ');
  });

  await passo('entrar e sair do 3D dez vezes não esgota a memória de vídeo', async () => {
    for (let i = 0; i < 10; i++) {
      await tocar('botao', 'Voltar');
      await tocar('botao', 'Mais');
      await tocar('botao', 'Ver em 3D');
      await ate('a vista 3D', () => naPagina(() => !!document.querySelector('.cena canvas')));
    }
    const { cores } = await olhar((await receber('Salvar foto')).bytes);
    conferir(cores > 8, `a última vista saiu com ${cores} cores`);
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
      await ate('a folha', () => naPagina(() => !!document.querySelector('.mesa')?.getAttribute('data-origem')));
      await esperar(800);
      await captura(`fase-${fase}`);
      await tocar('botao', 'Exportar');
      const png = await receber('Salvar PNG');
      writeFileSync(`${PASTA}/saida-fase-${fase}.png`, png.bytes);
      conferir((await olhar(png.bytes)).cores > 4, 'a imagem saiu vazia');
    });
  }

  await passo('sem internet: abre, desenha, exporta e mostra o 3D', async () => {
    await abrir();
    await ate('a cópia para uso sem internet', () => naPagina(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'), 40_000);
    servidor.kill();
    await ate('o site fora do ar', async () => !(await noAr(SITE)));
    await criarCruzamento();
    await porSimbolo('Picape');
    await tocar('botao', 'Pronto');
    await tocar('botao', 'Mais');
    await tocar('botao', 'Ver em 3D');
    await ate('a vista 3D', () => naPagina(() => !!document.querySelector('.cena canvas')), 30_000);
    await esperar(800);
    await captura('sem-internet-3d');
    await tocar('botao', 'Voltar');
    await tocar('botao', 'Exportar');
    conferir(lerPng((await receber('Salvar PNG')).bytes).largura === 1890, 'a imagem saiu errada');
  });
  servidor.kill();
  servidor = await abrirSite();

  await passo('aparência escura do aparelho', async () => {
    simctl('ui', udid, 'appearance', 'dark');
    await abrir();
    await captura('escuro-inicio');
    await criarCruzamento();
    await captura('escuro-editor');
    simctl('ui', udid, 'appearance', 'light');
  });

  // Por último: aqui o vigia não segura o arquivo, para ver o que o próprio iPhone mostra.
  await passo('o que o iPhone mostra ao salvar', async () => {
    await safari('/url', { url: 'about:blank' });
    await safari('/url', { url: SITE });
    await ate('o site', pronta);
    await safari(`/element/${idDe(await ate('um croqui', () => safari<Peca | null>('/execute/sync', { script: `return document.querySelector('.croquis .abrir')`, args: [] })))}/click`);
    await tocar('botao', 'Exportar');
    await tocar('botao', 'Salvar PNG');
    await esperar(4000);
    await captura('salvar-de-verdade');
  });

  falhou = resultados.some((r) => r.erro);
} finally {
  if (sessao) await pedir('DELETE', `/session/${sessao}`).catch(() => null);
  motorista.kill();
  servidor.kill();
}
console.log(`\n${resultados.filter((r) => !r.erro).length} de ${resultados.length} certos em ${nome}`);
process.exit(falhou ? 1 : 0);
