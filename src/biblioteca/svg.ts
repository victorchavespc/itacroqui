// Lê um SVG da biblioteca e transforma em traços. Desenhar os traços aqui, em vez de usar o arquivo como
// imagem, mantém a espessura da linha igual em todos os símbolos e em qualquer tamanho.

/** Matriz [a b c d e f], como no canvas. */
export type Matriz = [number, number, number, number, number, number];

export interface Traco {
  d: string;
  matriz: Matriz;
  /** Cor de fundo, ou null. */
  fundo: string | null;
  /** Cor da linha, ou null. */
  linha: string | null;
  /** Espessura em relação à linha principal do símbolo, que vale 1. */
  espessura: number;
  tracejado: number[] | null;
  regra: 'nonzero' | 'evenodd';
  /** Parte que recebe a cor escolhida pelo Perito, como a lataria de um veículo. */
  pintura: boolean;
  /** Cores no estilo realista. Null usa a cor do desenho técnico. */
  real: string | null;
  linhaReal: string | null;
}

export interface DesenhoVetorial {
  x: number;
  y: number;
  largura: number;
  altura: number;
  tracos: Traco[];
}

const IDENTIDADE: Matriz = [1, 0, 0, 1, 0, 0];

export const multiplicar = (m: Matriz, n: Matriz): Matriz => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

function lerTransform(texto: string | null): Matriz {
  let m = IDENTIDADE;
  for (const [, nome, args] of (texto ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = args!.split(/[\s,]+/).filter(Boolean).map(Number);
    const [a = 0, b = 0, c = 0] = v;
    if (nome === 'translate') m = multiplicar(m, [1, 0, 0, 1, a, b]);
    else if (nome === 'scale') m = multiplicar(m, [a, 0, 0, v.length > 1 ? b : a, 0, 0]);
    else if (nome === 'rotate') {
      const r = (a * Math.PI) / 180;
      m = multiplicar(m, [1, 0, 0, 1, b, c]);
      m = multiplicar(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]);
      m = multiplicar(m, [1, 0, 0, 1, -b, -c]);
    } else if (nome === 'matrix' && v.length === 6) m = multiplicar(m, v as Matriz);
    else throw new Error(`transform não suportado: ${nome}`);
  }
  return m;
}

interface Estilo {
  fundo: string;
  linha: string;
  espessura: number;
  tracejado: string;
  regra: string;
  pintura: boolean;
  real: string | null;
  linhaReal: string | null;
}

const NAO_DESENHA = new Set(['title', 'desc', 'metadata', 'defs']);

function caminho(tag: string, num: (nome: string) => number, atr: (nome: string) => string | null): string {
  switch (tag) {
    case 'path':
      return atr('d') ?? '';
    case 'line':
      return `M${num('x1')} ${num('y1')}L${num('x2')} ${num('y2')}`;
    case 'polyline':
    case 'polygon': {
      const pontos = (atr('points') ?? '').trim().split(/[\s,]+/).map(Number);
      let d = '';
      for (let i = 0; i + 1 < pontos.length; i += 2) d += `${i ? 'L' : 'M'}${pontos[i]} ${pontos[i + 1]}`;
      return tag === 'polygon' ? `${d}Z` : d;
    }
    case 'rect': {
      const [x, y, l, h] = [num('x'), num('y'), num('width'), num('height')];
      const rx = Math.min(num('rx') || num('ry'), l / 2);
      const ry = Math.min(num('ry') || num('rx'), h / 2);
      if (!rx || !ry) return `M${x} ${y}h${l}v${h}h${-l}Z`;
      const arco = (dx: number, dy: number) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`;
      return `M${x + rx} ${y}h${l - 2 * rx}${arco(rx, ry)}v${h - 2 * ry}${arco(-rx, ry)}h${2 * rx - l}${arco(-rx, -ry)}v${2 * ry - h}${arco(rx, -ry)}Z`;
    }
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = [num('cx'), num('cy')];
      const [rx, ry] = tag === 'circle' ? [num('r'), num('r')] : [num('rx'), num('ry')];
      return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
    }
    default:
      throw new Error(`elemento não suportado: ${tag}`);
  }
}

/** Dá erro quando o arquivo usa um recurso que os traços não cobrem (texto, degradê, recorte…). */
export function lerSvg(codigo: string): DesenhoVetorial {
  const raiz = new DOMParser().parseFromString(codigo, 'image/svg+xml').documentElement;
  if (raiz.tagName.toLowerCase() !== 'svg') throw new Error('não é um SVG');
  const vista = (raiz.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const [x = 0, y = 0, largura = 0, altura = 0] =
    vista.length === 4 ? vista : [0, 0, parseFloat(raiz.getAttribute('width') ?? ''), parseFloat(raiz.getAttribute('height') ?? '')];
  if (!(largura > 0) || !(altura > 0)) throw new Error('sem viewBox');

  const tracos: Traco[] = [];
  const visitar = (el: Element, herdado: Estilo, acima: Matriz) => {
    const css = new Map(
      (el.getAttribute('style') ?? '').split(';').map((p) => p.split(':').map((t) => t.trim()) as [string, string]),
    );
    const atr = (nome: string) => css.get(nome) ?? el.getAttribute(nome);
    for (const nome of ['clip-path', 'mask', 'filter', 'class']) if (atr(nome)) throw new Error(`recurso não suportado: ${nome}`);
    const num = (nome: string) => parseFloat(atr(nome) ?? '') || 0;
    const estilo: Estilo = {
      fundo: atr('fill') ?? herdado.fundo,
      linha: atr('stroke') ?? herdado.linha,
      espessura: atr('stroke-width') === null ? herdado.espessura : num('stroke-width'),
      tracejado: atr('stroke-dasharray') ?? herdado.tracejado,
      regra: atr('fill-rule') ?? herdado.regra,
      pintura: atr('data-pintura') === null ? herdado.pintura : atr('data-pintura') === 'sim',
      real: atr('data-real') ?? herdado.real,
      linhaReal: atr('data-real-linha') ?? herdado.linhaReal,
    };
    if (estilo.fundo.startsWith('url') || estilo.linha.startsWith('url')) throw new Error('degradê não suportado');
    const matriz = multiplicar(acima, lerTransform(el.getAttribute('transform')));
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'g') {
      for (const filho of Array.from(el.children)) if (!NAO_DESENHA.has(filho.tagName.toLowerCase())) visitar(filho, estilo, matriz);
      return;
    }
    const d = caminho(tag, num, atr);
    const cheio = estilo.linha === 'none' || estilo.espessura === 0;
    if (!d || (cheio && estilo.fundo === 'none')) return;
    tracos.push({
      d,
      matriz,
      fundo: estilo.fundo === 'none' ? null : estilo.fundo,
      linha: cheio ? null : estilo.linha,
      espessura: estilo.espessura,
      tracejado: estilo.tracejado === 'none' ? null : estilo.tracejado.split(/[\s,]+/).map(Number),
      regra: estilo.regra === 'evenodd' ? 'evenodd' : 'nonzero',
      pintura: estilo.pintura,
      real: estilo.real,
      linhaReal: estilo.linhaReal,
    });
  };
  visitar(raiz, { fundo: '#000', linha: 'none', espessura: 1, tracejado: 'none', regra: 'nonzero', pintura: false, real: null, linhaReal: null }, IDENTIDADE);
  if (tracos.length === 0) throw new Error('desenho vazio');

  // A linha principal é a definida na raiz do arquivo; sem ela, a mais grossa.
  const daRaiz = parseFloat(raiz.getAttribute('stroke-width') ?? '');
  const principal = daRaiz || Math.max(...tracos.filter((t) => t.linha).map((t) => t.espessura), 0) || 1;
  for (const t of tracos) {
    t.espessura /= principal;
    t.tracejado = t.tracejado?.map((v) => v / principal) ?? null;
  }
  return { x, y, largura, altura, tracos };
}
