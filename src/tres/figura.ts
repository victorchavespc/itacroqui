// Desenhos da biblioteca transformados em textura e em silhueta para a vista 3D.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { acharSimbolo } from '../biblioteca/biblioteca.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { Pincel, POR_MM } from '../desenho/pincel.ts';
import { type Aparencia, desenharSimbolo } from '../desenho/simbolos.ts';

/** Tamanho em que o símbolo é desenhado: define a espessura da linha em relação a ele. */
const PAPEL_MM = 90;

export interface Figura {
  tela: HTMLCanvasElement;
  largura: number;
  altura: number;
}

export function figura(id: string, aparencia: Aparencia = {}, fundo?: string, pontos = 768): Figura | null {
  const s = acharSimbolo(id);
  if (!s) return null;
  const maior = Math.max(s.largura, s.altura);
  const tela = document.createElement('canvas');
  tela.width = Math.max(32, Math.round((pontos * s.largura) / maior));
  tela.height = Math.max(32, Math.round((pontos * s.altura) / maior));
  const ctx = tela.getContext('2d', { willReadFrequently: true })!;
  if (fundo) {
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, tela.width, tela.height);
  }
  const porMetro = (PAPEL_MM * POR_MM) / maior;
  const [l, h] = [s.largura * porMetro, s.altura * porMetro];
  ctx.scale(tela.width / l, tela.height / h);
  const pincel = new Pincel(ctx, { x: 0, y: 0, largura: s.largura, altura: s.altura }, { ...AMBIENTE, mm: maior / PAPEL_MM }, { estilo: 'realista' });
  desenharSimbolo(pincel, id, l, h, new DOMMatrix(), { ...aparencia, chapado: true });
  return { tela, largura: s.largura, altura: s.altura };
}

export function textura(tela: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(tela);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Cor num ponto da figura, de 0 a 1 nos dois lados. */
export function corEm(tela: HTMLCanvasElement, x: number, y: number, reserva: string): string {
  const [r, g, b, a] = tela.getContext('2d')!.getImageData(Math.floor(x * (tela.width - 1)), Math.floor(y * (tela.height - 1)), 1, 1).data;
  return a! > 200 ? `rgb(${r} ${g} ${b})` : reserva;
}

/**
 * Onde o desenho começa e termina em cada fatia, de 0 a 1. Em pé, cada fatia é uma coluna; deitado, uma linha.
 * Fatia vazia vira null.
 */
export function silhueta(tela: HTMLCanvasElement, fatias: number, por: 'coluna' | 'linha'): ([number, number] | null)[] {
  const { width, height } = tela;
  const { data } = tela.getContext('2d')!.getImageData(0, 0, width, height);
  const [quantas, fundo] = por === 'coluna' ? [width, height] : [height, width];
  return Array.from({ length: fatias }, (_, i) => {
    const f = Math.min(quantas - 1, Math.round(((i + 0.5) / fatias) * quantas));
    const cheio = (j: number) => data[4 * (por === 'coluna' ? j * width + f : f * width + j) + 3]! > 128;
    let a = 0;
    let b = fundo - 1;
    while (a < fundo && !cheio(a)) a++;
    if (a === fundo) return null;
    while (b > a && !cheio(b)) b--;
    return [a / fundo, (b + 1) / fundo];
  });
}
