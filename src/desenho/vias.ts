// Desenha as vias por baixo de tudo. Todas são feitas juntas, em camadas: assim duas vias que se tocam viram uma só.
import { direcao, distancia, grausDe, type Ponto, soma, sub, vezes } from '../dominio/geometria.ts';
import { aoLongo, paralela } from '../dominio/linhas.ts';
import { TRACO_FINO_MM, TRACO_MM } from '../dominio/papel.ts';
import type { Pavimento, Via } from '../dominio/tipos.ts';
import { desenhoDaVia, type FaixaPintada } from '../dominio/vias.ts';
import { ACOSTAMENTO, ASFALTO, TINTA } from './cores.ts';
import { type Pincel, POR_MM } from './pincel.ts';
import { desenharSimbolo } from './simbolos.ts';
import type { Textura } from './texturas.ts';

/** Traço e vão da faixa tracejada, em metros de pista. Na folha, nunca menores que o legível. */
const TRACEJADA_M = [2, 2];
const MENOR_TRACO_MM = 1.4;

interface Piso {
  cor: string;
  textura?: readonly [Textura, string];
}

/** O tipo de piso é distinguido pela textura, para valer também em preto e branco. */
const TECNICO: Record<Pavimento, Piso> = {
  asfalto: { cor: ASFALTO },
  calcamento: { cor: '#f1f2f0', textura: ['calcamento', '#8b9196'] },
  terra: { cor: '#f7f7f5', textura: ['terra', '#5f656b'] },
  ciclovia: { cor: '#edeeec' },
};
const REALISTA: Record<Pavimento, Piso> = {
  asfalto: { cor: '#686d71', textura: ['asfalto', '#d5d8da'] },
  calcamento: { cor: '#b0a89c', textura: ['calcamento', '#6d665c'] },
  terra: { cor: '#c79f70', textura: ['terra', '#7d5a35'] },
  ciclovia: { cor: '#a9473c', textura: ['asfalto', '#e6c4be'] },
};
const A_MAO: Record<Pavimento, Piso> = { ...TECNICO, asfalto: { cor: '#fff', textura: ['lapis', '#b9bdbf'] }, ciclovia: { cor: '#fff' } };

const FORA = {
  tecnico: { calcada: { cor: '#fff' }, acostamento: { cor: ACOSTAMENTO }, ilha: { cor: '#fff' } },
  mao: { calcada: { cor: '#fff' }, acostamento: { cor: '#fff' }, ilha: { cor: '#fff' } },
  realista: {
    calcada: { cor: '#d3cfc6', textura: ['concreto', '#8b867b'] },
    acostamento: { cor: '#84898c', textura: ['asfalto', '#dfe1e2'] },
    ilha: { cor: '#93b07b', textura: ['grama', '#4f7440'] },
  },
} satisfies Record<string, Record<string, Piso>>;

export function desenharVias(pincel: Pincel, vias: readonly Via[]): void {
  const { ctx, estilo } = pincel;
  const desenhos = vias.map(desenhoDaVia);
  const pisos = { tecnico: TECNICO, realista: REALISTA, mao: A_MAO }[estilo];
  const fora: Record<'calcada' | 'acostamento' | 'ilha', Piso> = FORA[estilo];
  const linhas = (lista: readonly Ponto[][], espessura: number, cor = TINTA) => {
    ctx.beginPath();
    for (const l of lista) pincel.caminho(l);
    // Metade da linha some debaixo do preenchimento: ponta redonda sobraria do lado de fora.
    pincel.contornar(espessura, cor, [], 'butt');
  };
  const cheios = (lista: readonly Ponto[][], piso: Piso) => {
    for (const p of lista) {
      ctx.beginPath();
      pincel.caminho(p, true);
      pincel.preencher(piso.cor);
      if (piso.textura) pincel.texturizar(...piso.textura);
    }
  };
  // O preenchimento de uma via cobre a borda da outra: onde elas se encontram, não sobra linha atravessada.
  desenhos.forEach((d) => linhas(d.limites, TRACO_FINO_MM * 2));
  // O acostamento é pavimentado, e a calçada não: um tom mais claro que a pista os distingue.
  desenhos.forEach((d, i) => cheios([d.contorno], fora[vias[i]!.beira === 'acostamento' ? 'acostamento' : 'calcada']));
  desenhos.forEach((d) => linhas(d.bordas, TRACO_MM * 2));
  desenhos.forEach((d, i) => cheios([d.pista], pisos[vias[i]!.pavimento]));
  desenhos.forEach((d, i) => {
    cheios(d.ilhas, fora.ilha);
    linhas(d.ilhas.map((x) => [...x, x[0]!]), TRACO_MM);
    for (const f of d.faixas) {
      ctx.beginPath();
      pincel.caminho(f.pontos);
      const traco = TRACEJADA_M.map((m) => Math.max(MENOR_TRACO_MM, m / pincel.amb.mm));
      pincel.contornar(f.estilo === 'divisoria' ? TRACO_MM * 0.9 : TRACO_FINO_MM * 1.25, corDaFaixa(pincel, f), f.tracejada ? traco : []);
    }
    if (vias[i]!.pavimento === 'ciclovia') desenharBicicletas(pincel, vias[i]!);
  });
}

/** Amarela entre sentidos opostos e branca no resto, como na pintura de verdade. No desenho técnico, tudo em tinta. */
const corDaFaixa = (pincel: Pincel, f: FaixaPintada): string => (pincel.estilo !== 'realista' ? TINTA : f.estilo === 'divisoria' ? '#f3c433' : '#f6f6f3');

/** O piso da ciclovia só se reconhece pela bicicleta pintada nele. */
function desenharBicicletas(pincel: Pincel, v: Via): void {
  const { mm } = pincel.amb;
  for (const eixo of desenhoDaVia(v).eixos) {
    const faixa = v.maoUnica ? eixo.largura : eixo.largura / 2;
    const altura = Math.min(faixa * 1.35, 3);
    if (altura / mm < 2.2) continue;
    const total = eixo.pontos.slice(1).reduce((t, p, i) => t + distancia(eixo.pontos[i]!, p), 0);
    const quantas = Math.max(1, Math.round(total / Math.max(8 * altura, 30 * mm)));
    // O sentido da direita anda para o fim do eixo; o outro, para o começo.
    for (const lado of v.maoUnica ? [0] : [1, -1]) {
      const caminho = lado === 0 ? eixo.pontos : paralela(eixo.pontos, (-lado * eixo.largura) / 4);
      const pontos = aoLongo(caminho, total / (quantas * 4)).filter((_, i) => i % 4 === (lado === -1 ? 3 : 1));
      for (const { ponto, direcao: u } of pontos) {
        const c = pincel.p(ponto);
        const [l, h] = [altura * 0.606 * pincel.k, altura * pincel.k];
        const matriz = new DOMMatrix().translate(c.x, c.y).rotate(grausDe(u) + (lado === -1 ? -90 : 90)).translate(-l / 2, -h / 2);
        desenharSimbolo(pincel, 'bicicleta-no-piso', l, h, matriz);
      }
    }
  }
}

/** Ponta de seta em q, vinda de p. */
export function pontaDeSeta(pincel: Pincel, p: Ponto, q: Ponto, tamanhoMm: number, cor: string = TINTA): void {
  const { ctx, amb } = pincel;
  const u = direcao(p, q);
  const base = sub(q, vezes(u, tamanhoMm * amb.mm));
  const lado = vezes({ x: -u.y, y: u.x }, tamanhoMm * 0.34 * amb.mm);
  ctx.beginPath();
  pincel.caminho([q, soma(base, lado), sub(base, lado)], true);
  pincel.preencher(cor);
}

/** Quadriculado de apoio, por cima da base e por baixo dos objetos. */
export function desenharGrade(pincel: Pincel, lado: number, larguraMm: number, alturaMm: number): void {
  const { ctx, folha, amb } = pincel;
  const [l, h] = [larguraMm * amb.mm, alturaMm * amb.mm];
  const quinta = (v: number) => Math.round(v / lado) % 5 === 0;
  for (const forte of [false, true]) {
    ctx.beginPath();
    for (let x = Math.ceil(folha.x / lado) * lado; x < folha.x + l; x += lado) {
      if (quinta(x) !== forte) continue;
      const q = (x - folha.x) * pincel.k;
      ctx.moveTo(q, 0);
      ctx.lineTo(q, alturaMm * POR_MM);
    }
    for (let y = Math.ceil(folha.y / lado) * lado; y < folha.y + h; y += lado) {
      if (quinta(y) !== forte) continue;
      const q = (y - folha.y) * pincel.k;
      ctx.moveTo(0, q);
      ctx.lineTo(larguraMm * POR_MM, q);
    }
    pincel.contornar(forte ? 0.16 : 0.1, forte ? '#a9b4bc' : '#c5cdd2');
  }
}
