// Tamanhos em milímetros de papel, iguais em qualquer escala, e a geometria das anotações.
import { type Caixa, cantosGirados, direcao, distancia, esquerda, grausDe, meio, type Ponto, soma, vezes } from './geometria.ts';
import { corpoDaParede, paraFora } from './paredes.ts';
import type { Cota, EspessuraDeLinha, Parede, Referencia, Texto, Vestigio } from './tipos.ts';
import type { LugarDaMedida } from './vias.ts';

export const TRACO_MM = 0.38;
export const TRACO_FINO_MM = 0.2;
export const LINHA_MM: Record<EspessuraDeLinha, number> = { fina: 0.25, media: 0.5, grossa: 0.9 };
export const TEXTO_MM: Record<Texto['tamanho'], number> = { pequeno: 3.1, normal: 3.8, grande: 5.4 };
export const ENTRELINHA = 1.25;
export const MARCADOR_MM = 3.15;
/** Metade do lado do quadrado com a letra do ponto fixo. */
export const LETRA_MM = 2.5;
export const COTA_TEXTO_MM = 3.7;
/** As medidas de amarração são muitas: letra um pouco menor. */
export const AMARRACAO_TEXTO_MM = 3.2;
/** Da face externa da parede até a linha de cota. */
export const COTA_DA_PAREDE_MM = 5.5;
export const NORTE_MM = { raio: 5.2, topo: 13.2 };

/** O que o desenho precisa saber sobre um símbolo da biblioteca. */
export interface InfoDoSimbolo {
  /** Menor lado maior no papel. Vestígio pequeno é ampliado até este tamanho. */
  minimoMm?: number;
}

/** O que vem de fora dos cálculos: escala do papel, biblioteca e largura dos textos. */
export interface Ambiente {
  /** Metros por milímetro de papel. */
  mm: number;
  simbolo(id: string): InfoDoSimbolo | undefined;
  /** Largura do texto em milímetros. */
  medirTexto(texto: string, tamanhoMm: number, peso: number, italico?: boolean): number;
}

/** Tamanho em que o símbolo é desenhado, em metros. O real, ou o mínimo legível. */
export function tamanhoDesenhado(
  o: { simbolo: string | null; largura: number; altura: number },
  amb: Ambiente,
): { largura: number; altura: number; ampliado: boolean } {
  const minimo = o.simbolo === null ? undefined : amb.simbolo(o.simbolo)?.minimoMm;
  const maior = Math.max(o.largura, o.altura);
  const fator = minimo ? Math.max(1, (minimo * amb.mm) / maior) : 1;
  return { largura: o.largura * fator, altura: o.altura * fator, ampliado: fator > 1.001 };
}

export const centroDoMarcador = (v: Pick<Vestigio | Referencia, 'x' | 'y' | 'marcadorMm'>, mm: number): Ponto => ({
  x: v.x + v.marcadorMm.dx * mm,
  y: v.y + v.marcadorMm.dy * mm,
});

/** Deixa o texto de pé: nunca de cabeça para baixo; na vertical, lê-se de baixo para cima. */
export function grausLegiveis(graus: number): number {
  let g = ((graus % 180) + 180) % 180;
  if (g >= 90 - 1e-6) g -= 180;
  return g;
}

export interface DesenhoDaCota {
  /** Pontas da linha de cota. */
  p: Ponto;
  q: Ponto;
  /** Linhas de chamada, dos pontos medidos até um pouco além da linha de cota. */
  chamadas: [Ponto, Ponto][];
  /** Centro da base do texto. */
  texto: Ponto;
  giro: number;
}

function montarCota(a: Ponto, b: Ponto, inicioA: Ponto, inicioB: Ponto, afastamento: Ponto, mm: number): DesenhoDaCota {
  const p = soma(a, afastamento);
  const q = soma(b, afastamento);
  const giro = grausLegiveis(grausDe(direcao(a, b)));
  const cima = { x: Math.sin((giro * Math.PI) / 180), y: -Math.cos((giro * Math.PI) / 180) };
  const tamanho = Math.hypot(afastamento.x, afastamento.y);
  const chamadas: [Ponto, Ponto][] = [];
  if (tamanho > 1.5 * mm) {
    const n = vezes(afastamento, 1 / tamanho);
    for (const [inicio, fim] of [[inicioA, p], [inicioB, q]] as const) {
      if (distancia(inicio, fim) > 1.5 * mm) chamadas.push([soma(inicio, vezes(n, mm)), soma(fim, vezes(n, 1.6 * mm))]);
    }
  }
  return { p, q, chamadas, texto: soma(meio(p, q), vezes(cima, 1.4 * mm)), giro };
}

export function desenhoDaCota(c: Cota, mm: number): DesenhoDaCota {
  const n = vezes(esquerda(direcao(c.a, c.b)), c.afastamentoMm * mm);
  return montarCota(c.a, c.b, c.a, c.b, n, mm);
}

/** Cota da própria parede, do lado de fora dela. */
export function desenhoDaCotaDaParede(w: Parede, mm: number): DesenhoDaCota {
  const [, , be, ae] = corpoDaParede(w);
  return montarCota(w.a, w.b, ae, be, vezes(paraFora(w), w.espessura + COTA_DA_PAREDE_MM * mm), mm);
}

/** Comprimento da seta que mostra o raio da curva. O centro costuma ficar longe demais para caber na folha. */
const SETA_DO_RAIO_MM = 24;

/** Medida de uma via: na ponta dela, por fora, ou em cima da própria via. */
export function desenhoDaMedidaDaVia(l: LugarDaMedida, mm: number): DesenhoDaCota {
  if (l.campo === 'raio') {
    const u = direcao(l.b, l.a);
    return montarCota(l.b, soma(l.b, vezes(u, Math.min(distancia(l.a, l.b), SETA_DO_RAIO_MM * mm))), l.b, l.b, { x: 0, y: 0 }, mm);
  }
  return montarCota(l.a, l.b, l.a, l.b, l.fora ? vezes(l.fora, COTA_DA_PAREDE_MM * mm) : { x: 0, y: 0 }, mm);
}

export function caixaDaLetra(r: Referencia, mm: number): Caixa {
  const c = centroDoMarcador(r, mm);
  const l = LETRA_MM * mm;
  return { x: c.x - l, y: c.y - l, largura: 2 * l, altura: 2 * l };
}

/** Retângulo ocupado por um texto de uma linha cuja base está centrada em `base`. */
export function cantosDoTexto(base: Ponto, larguraMm: number, tamanhoMm: number, giro: number, mm: number): Ponto[] {
  const r = (giro * Math.PI) / 180;
  const cima = { x: Math.sin(r), y: -Math.cos(r) };
  const centro = soma(base, vezes(cima, tamanhoMm * 0.36 * mm));
  return cantosGirados(centro, (larguraMm + 0.8) * mm, tamanhoMm * 0.95 * mm, giro);
}

export function medidasDoTexto(t: Texto, amb: Ambiente): { linhas: string[]; largura: number; altura: number; tamanhoMm: number } {
  const tamanhoMm = TEXTO_MM[t.tamanho];
  const linhas = t.texto.split('\n');
  const largura = Math.max(2, ...linhas.map((l) => amb.medirTexto(l, tamanhoMm, t.negrito ? 700 : 500))) * amb.mm;
  return { linhas, largura, altura: linhas.length * tamanhoMm * ENTRELINHA * amb.mm, tamanhoMm };
}
