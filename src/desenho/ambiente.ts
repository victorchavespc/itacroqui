// O que o desenho precisa do navegador: fontes, largura dos textos e a biblioteca.
import { acharSimbolo } from '../biblioteca/biblioteca.ts';
import { metrosPorMm } from '../dominio/escala.ts';
import type { Ambiente } from '../dominio/papel.ts';
import type { Croqui } from '../dominio/tipos.ts';

export const FAMILIA = 'Barlow, system-ui, sans-serif';

export const fonte = (tamanho: number, peso: number, italico = false): string => `${italico ? 'italic ' : ''}${peso} ${tamanho}px ${FAMILIA}`;

/** As fontes vão junto com o site. Precisam estar prontas antes da primeira medida de texto. A que não chegar é trocada pela do aparelho. */
export async function carregarFontes(): Promise<void> {
  const usadas = [fonte(20, 500), fonte(20, 600), fonte(20, 700), fonte(20, 500, true)];
  const prazo = new Promise((pronto) => setTimeout(pronto, 4000));
  await Promise.race([Promise.allSettled(usadas.map((f) => document.fonts.load(f, 'Croqui 1≈'))), prazo]);
  larguras.clear();
}

const TAMANHO_DE_MEDIDA = 100;
const larguras = new Map<string, number>();
let regua: CanvasRenderingContext2D | null = null;

export function medirTexto(texto: string, tamanhoMm: number, peso: number, italico = false): number {
  const chave = `${peso}${italico ? 'i' : ''}${texto}`;
  let largura = larguras.get(chave);
  if (largura === undefined) {
    regua ??= document.createElement('canvas').getContext('2d')!;
    regua.font = fonte(TAMANHO_DE_MEDIDA, peso, italico);
    largura = regua.measureText(texto).width / TAMANHO_DE_MEDIDA;
    if (larguras.size > 5000) larguras.clear();
    larguras.set(chave, largura);
  }
  return largura * tamanhoMm;
}

export const AMBIENTE = { simbolo: acharSimbolo, medirTexto };

export const ambienteDe = (croqui: Croqui): Ambiente => ({ ...AMBIENTE, mm: metrosPorMm(croqui.folha) });
