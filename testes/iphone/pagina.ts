// Serve o site pronto e conversa com a página aberta, sem ligar nenhuma automação no navegador: a página pergunta
// o que fazer em /piloto/ e devolve a resposta. O site fica em /itacroqui/, como no endereço publicado.
import { readFile } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';

export const PORTA = Number(process.env.PORTA ?? 4173);
export const SITE = `http://localhost:${PORTA}/itacroqui/`;
/** Página sem nada do itacroqui: serve de comparação e para saber onde a página começa na tela. */
export const SIMPLES = `http://localhost:${PORTA}/piloto/simples`;

export interface Toque {
  tipo: string;
  x: number;
  y: number;
  quando: number;
  noAlvo: boolean;
}
/** O que o site entregou ao aparelho, quando ninguém segura o arquivo. */
export interface Aviso {
  como: 'baixado' | 'pelo menu' | 'recusado';
  nome: string;
}
export interface Piloto {
  toques: Toque[];
  erros: string[];
  arquivos: { nome: string; como: string; blob: Blob }[];
  /** O que aconteceu com a tela por último: teclado que sobe, painel que rola. */
  tela: string[];
  alvo: Element | null;
  rodar: (id: number, f: () => unknown) => void;
}
declare global {
  interface Window {
    piloto: Piloto;
  }
}

/** Roda dentro da página, antes do site. */
function naChegada(): void {
  const pagina = Math.random().toString(36).slice(2);
  const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const piloto: Piloto = {
    toques: [],
    erros: [],
    arquivos: [],
    tela: [],
    alvo: null,
    rodar: (id, f) => {
      Promise.resolve()
        .then(f)
        .then(
          (v) => ({ v }),
          (e: unknown) => ({ e: String(e) }),
        )
        .then((r) => fetch(`/piloto/resposta/${id}`, { method: 'POST', body: JSON.stringify({ ...r, erros: piloto.erros.splice(0) }) }))
        .catch(() => {});
    },
  };
  window.piloto = piloto;

  addEventListener('error', (e) => piloto.erros.push(e.message));
  addEventListener('unhandledrejection', (e) => piloto.erros.push(String(e.reason)));
  const antes = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    piloto.erros.push(a.map(String).join(' '));
    antes(...a);
  };

  // Só escuta: não muda o que o toque faz.
  const anotar = (tipo: string, x: number, y: number, e: Event) =>
    piloto.toques.push({ tipo, x, y, quando: e.timeStamp, noAlvo: !!piloto.alvo?.contains(e.target as Node) });
  for (const tipo of ['touchstart', 'touchend', 'touchcancel'] as const)
    addEventListener(tipo, (e) => anotar(tipo, e.changedTouches[0]!.clientX, e.changedTouches[0]!.clientY, e), { capture: true, passive: true });
  addEventListener('click', (e) => anotar('click', e.clientX, e.clientY, e), { capture: true, passive: true });

  const vv = window.visualViewport!;
  const contar = (o: string, e: Element | null) => {
    piloto.tela.push(`${Math.round(performance.now())} ${o} ${Math.round(vv.height)}${e ? ` rolado ${Math.round(e.scrollTop)}` : ''}`);
    if (piloto.tela.length > 25) piloto.tela.shift();
  };
  const gaveta = () => document.querySelector('.conteudo');
  for (const tipo of ['resize', 'scroll']) vv.addEventListener(tipo, () => contar(`tela-${tipo}`, gaveta()));
  document.addEventListener('scroll', (e) => contar('rolou', e.target instanceof Element ? e.target : null), { capture: true, passive: true });
  addEventListener('focusin', () => contar('entrou', gaveta()));

  // Fica com os arquivos que o site entrega, em vez de abrir o menu do aparelho.
  if (!location.search.includes('de-verdade')) {
    const blobs = new Map<string, Blob>();
    const criar = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b: Blob) => {
      const u = criar(b);
      blobs.set(u, b);
      return u;
    };
    const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.download && blobs.has(this.href)) piloto.arquivos.push({ nome: this.download, como: 'baixado', blob: blobs.get(this.href)! });
      else clicar.call(this);
    };
    navigator.share = (d?: ShareData) => {
      for (const f of d?.files ?? []) piloto.arquivos.push({ nome: f.name, como: 'pelo menu Compartilhar', blob: f });
      return Promise.resolve();
    };
  } else {
    // Entrega ao aparelho de verdade e só avisa. O aviso sai antes: a pergunta do iPhone para os programas da página.
    const avisar = (a: Aviso) => void fetch('/piloto/aviso', { method: 'POST', keepalive: true, body: JSON.stringify(a) });
    const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.download) avisar({ como: 'baixado', nome: this.download });
      clicar.call(this);
    };
    const menu = navigator.share?.bind(navigator);
    if (menu)
      navigator.share = (d?: ShareData) => {
        avisar({ como: 'pelo menu', nome: d?.files?.map((f) => `${f.name} (${f.type})`).join(', ') ?? '' });
        const r = menu(d);
        r.catch((e: DOMException) => avisar({ como: 'recusado', nome: `${e.name}: ${e.message}` }));
        return r;
      };
  }

  void (async () => {
    for (;;) {
      // Se o iPhone abrir a página em duas abas, só responde a que está na frente.
      if (document.hidden) {
        await espera(300);
        continue;
      }
      try {
        const id = await (await fetch(`/piloto/proximo?pagina=${pagina}`)).text();
        if (!id) continue;
        const s = document.createElement('script');
        s.src = `/piloto/ordem/${id}.js`;
        s.onload = () => s.remove();
        document.head.append(s);
      } catch {
        await espera(300);
      }
    }
  })();
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

let foraDoAr = false;
/** Fora do ar, nenhum arquivo do site é entregue: para a página, é como estar sem internet. */
export const cortarInternet = (sim: boolean): void => void (foraDoAr = sim);

let aberta = '';
export const paginaAberta = (): string => aberta;
const fila: number[] = [];
let esperando: { pagina: string; res: ServerResponse } | null = null;
const ordens = new Map<number, { codigo: string; responder: (r: { v?: unknown; e?: string }) => void }>();
export const erros: string[] = [];
export const avisos: Aviso[] = [];
let recebido = Buffer.alloc(0);

function entregar(): void {
  if (!esperando || esperando.pagina !== aberta || fila.length === 0) return;
  esperando.res.end(String(fila.shift()));
  esperando = null;
}

const COM_PILOTO = '<script src="/piloto/piloto.js"></script>';
const PAGINA_SIMPLES = `<!doctype html><meta name="viewport" content="width=device-width">${COM_PILOTO}
  <style>button{position:fixed;inset:20px;font:24px sans-serif}</style><button>Página simples</button>`;

export const servidor = createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url!, SITE);
  const mandar = (corpo: string | Buffer, tipo = '.html') => res.writeHead(200, { 'content-type': TIPOS[tipo] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(corpo);
  const corpo = async () => {
    const partes: Buffer[] = [];
    for await (const p of req) partes.push(p as Buffer);
    return Buffer.concat(partes);
  };
  if (pathname === '/piloto/piloto.js') return void mandar(`(${naChegada.toString()})()`, '.js');
  if (pathname === '/piloto/simples') return void mandar(PAGINA_SIMPLES);
  if (pathname === '/piloto/proximo') {
    aberta = searchParams.get('pagina')!;
    esperando?.res.end();
    const esta = { pagina: aberta, res };
    esperando = esta;
    const fim = setTimeout(() => {
      if (esperando === esta) esperando = null;
      res.end();
    }, 15_000);
    res.on('close', () => {
      clearTimeout(fim);
      if (esperando === esta) esperando = null;
    });
    return entregar();
  }
  if (pathname.startsWith('/piloto/ordem/')) return void mandar(ordens.get(Number.parseInt(pathname.slice(14), 10))?.codigo ?? '', '.js');
  if (pathname.startsWith('/piloto/resposta/')) {
    const id = Number(pathname.slice(17));
    const { erros: novos, ...r } = JSON.parse(String(await corpo())) as { v?: unknown; e?: string; erros: string[] };
    erros.push(...novos);
    ordens.get(id)?.responder(r);
    return void mandar('');
  }
  if (pathname === '/piloto/aviso') {
    avisos.push(JSON.parse(String(await corpo())) as Aviso);
    return void mandar('');
  }
  if (pathname === '/piloto/arquivo') {
    recebido = await corpo();
    return void mandar('');
  }
  if (foraDoAr) return void req.socket.destroy();
  const nome = normalize(decodeURIComponent(pathname.replace(/^\/itacroqui\//, ''))) || 'index.html';
  try {
    const arquivo = nome === '.' || nome === './' ? 'index.html' : nome;
    if (arquivo.startsWith('..') || !pathname.startsWith('/itacroqui/')) throw new Error('fora da pasta');
    const dados = await readFile(join('dist', arquivo));
    mandar(arquivo === 'index.html' ? String(dados).replace('<head>', `<head>${COM_PILOTO}`) : dados, extname(arquivo));
  } catch {
    res.writeHead(404).end();
  }
});

let numero = 0;
/** Roda na página aberta e devolve o resultado. A função não enxerga nada de fora dela. */
export function naPagina<T, A extends unknown[]>(f: (...a: A) => T | Promise<T>, ...a: A): Promise<T> {
  const id = ++numero;
  return new Promise<T>((ok, erro) => {
    const acabar = (r: { v?: unknown; e?: string }) => {
      clearTimeout(prazo);
      ordens.delete(id);
      if (r.e) erro(new Error(r.e));
      else ok(r.v as T);
    };
    const prazo = setTimeout(() => {
      const i = fila.indexOf(id);
      if (i >= 0) fila.splice(i, 1);
      acabar({ e: `a página não respondeu${i >= 0 ? ' (nem recebeu o pedido)' : ''}` });
    }, 90_000);
    ordens.set(id, { codigo: `piloto.rodar(${id}, () => (${f.toString()})(...${JSON.stringify(a)}))`, responder: acabar });
    fila.push(id);
    entregar();
  });
}
/** O último arquivo que a página mandou para /piloto/arquivo. */
export const arquivoRecebido = (): Buffer => recebido;
