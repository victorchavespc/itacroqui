// Conversões entre a tela (pixels CSS), a folha (décimos de milímetro) e o local (metros).
import { metrosPorMm } from '../dominio/escala.ts';
import type { Ponto } from '../dominio/geometria.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { LARGURA, POR_MM } from '../desenho/pincel.ts';

export interface Vista {
  /** Pixels por unidade da folha. */
  escala: number;
  /** Onde fica o canto da folha, em pixels. */
  x: number;
  y: number;
}

export interface Tela {
  largura: number;
  altura: number;
}

/** Computador, tablet deitado ou celular deitado: cabem barra e painel ao lado do desenho. Igual ao CSS. */
export const CONSULTA_LARGA = '(min-width: 900px), (min-width: 640px) and (max-height: 480px)';
export const telaLarga = (): boolean => matchMedia(CONSULTA_LARGA).matches;

/** Pixels por metro do local. */
export const pxPorMetro = (croqui: Croqui, v: Vista): number => (v.escala * POR_MM) / metrosPorMm(croqui.folha);

export function paraTela(croqui: Croqui, v: Vista, m: Ponto): Ponto {
  const k = pxPorMetro(croqui, v);
  return { x: v.x + (m.x - croqui.folha.x) * k, y: v.y + (m.y - croqui.folha.y) * k };
}

export function paraLocal(croqui: Croqui, v: Vista, p: Ponto): Ponto {
  const k = pxPorMetro(croqui, v);
  return { x: croqui.folha.x + (p.x - v.x) / k, y: croqui.folha.y + (p.y - v.y) / k };
}

/** Folha inteira na tela. No celular fica no alto, perto da barra; no computador, com respiro. */
export function enquadrar(tela: Tela, alturaTotalMm: number): Vista {
  const margem = Math.min(tela.largura, tela.altura) < 480 ? 8 : 24;
  const porLargura = (tela.largura - 2 * margem) / LARGURA;
  const porAltura = (tela.altura - 2 * margem) / (alturaTotalMm * POR_MM);
  const escala = Math.max(0.02, Math.min(porLargura, porAltura));
  return { escala, x: (tela.largura - LARGURA * escala) / 2, y: margem };
}

/** Aproxima mantendo parado o ponto da tela em `centro`. */
export function aproximar(v: Vista, fator: number, centro: Ponto, minima: number, maxima: number): Vista {
  const escala = Math.min(maxima, Math.max(minima, v.escala * fator));
  const f = escala / v.escala;
  return { escala, x: centro.x - (centro.x - v.x) * f, y: centro.y - (centro.y - v.y) * f };
}

/** Quando a folha cresce, mantém o desenho no mesmo lugar da tela. */
export function manterNoLugar(antes: Croqui, depois: Croqui, v: Vista): Vista {
  if (antes.folha === depois.folha) return v;
  const escala = (v.escala * metrosPorMm(depois.folha)) / metrosPorMm(antes.folha);
  const canto = paraTela(antes, v, depois.folha);
  return { escala, x: canto.x, y: canto.y };
}
