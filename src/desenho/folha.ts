// A folha completa: desenho em cima, rodapé embaixo. É a mesma na tela, na miniatura e na imagem exportada.
import { LARGURA_MM, metrosPorMm } from '../dominio/escala.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { ambienteDe } from './ambiente.ts';
import { desenharElementos } from './elementos.ts';
import { type ComoDesenhar, LARGURA, Pincel, POR_MM } from './pincel.ts';
import { desenharRodape, montarRodape, type Rodape } from './rodape.ts';

export interface MedidasDaFolha {
  /** Milímetros de papel. */
  largura: number;
  alturaDoDesenho: number;
  alturaTotal: number;
  rodape: Rodape;
}

const guardadas = new WeakMap<Croqui, MedidasDaFolha>();

export function medirFolha(croqui: Croqui): MedidasDaFolha {
  let m = guardadas.get(croqui);
  if (!m) {
    const rodape = montarRodape(croqui, ambienteDe(croqui));
    const alturaDoDesenho = croqui.folha.altura / metrosPorMm(croqui.folha);
    m = { largura: LARGURA_MM, alturaDoDesenho, alturaTotal: alturaDoDesenho + rodape.altura, rodape };
    guardadas.set(croqui, m);
  }
  return m;
}

/** Desenha a folha em unidades de papel (1600 de largura). Quem chama define a escala do canvas. */
export function desenharFolha(
  ctx: CanvasRenderingContext2D,
  croqui: Croqui,
  { pretoBranco = croqui.saida.pretoBranco, edicao = false, estilo = croqui.saida.estilo, transparente = false }: ComoDesenhar & { transparente?: boolean } = {},
): void {
  const m = medirFolha(croqui);
  const pincel = new Pincel(ctx, croqui.folha, ambienteDe(croqui), { pretoBranco, edicao, estilo });
  ctx.save();
  if (!transparente) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, LARGURA, m.alturaTotal * POR_MM);
  }
  ctx.save();
  ctx.translate(0, m.alturaDoDesenho * POR_MM);
  desenharRodape(pincel, m.rodape);
  ctx.restore();
  // No editor, o que está sendo arrastado para fora continua à vista; ao soltar, a folha cresce.
  if (!edicao) {
    ctx.beginPath();
    ctx.rect(0, 0, LARGURA, m.alturaDoDesenho * POR_MM);
    ctx.clip();
  }
  desenharElementos(pincel, croqui);
  ctx.restore();
}

/** Altura da folha inteira, com rodapé e título, para cada unidade de largura. */
export const proporcaoDaFolha = (croqui: Croqui): number => (medirFolha(croqui).alturaTotal * POR_MM) / LARGURA;

/** Folha inteira num canvas novo, com a largura pedida em pixels. */
export function folhaEmCanvas(croqui: Croqui, larguraPx: number, como: Parameters<typeof desenharFolha>[2] = {}): HTMLCanvasElement {
  const m = medirFolha(croqui);
  const tela = document.createElement('canvas');
  const escala = larguraPx / LARGURA;
  tela.width = larguraPx;
  tela.height = Math.round(m.alturaTotal * POR_MM * escala);
  const ctx = tela.getContext('2d')!;
  ctx.scale(escala, escala);
  desenharFolha(ctx, croqui, como);
  return tela;
}
