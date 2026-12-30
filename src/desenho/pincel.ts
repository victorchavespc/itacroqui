// Canvas com as unidades do croqui. A unidade é o décimo de milímetro de papel: a folha tem 1600 de largura
// em qualquer tela, e nenhum texto fica com tamanho abaixo do que o navegador aceita.
import { LARGURA_MM } from '../dominio/escala.ts';
import type { Caixa, Ponto } from '../dominio/geometria.ts';
import type { Ambiente } from '../dominio/papel.ts';
import { fonte } from './ambiente.ts';
import { semCor, TINTA } from './cores.ts';

export const POR_MM = 10;
export const LARGURA = LARGURA_MM * POR_MM;

export interface OpcoesDoTexto {
  tamanhoMm: number;
  peso?: number;
  italico?: boolean;
  cor?: string;
  alinhar?: 'left' | 'center' | 'right';
  /** Contorno branco, para o texto ser lido em cima de outras linhas. */
  halo?: boolean;
}

export class Pincel {
  /** Décimos de milímetro por metro do local. */
  readonly k: number;
  readonly ctx: CanvasRenderingContext2D;
  readonly folha: Caixa;
  readonly amb: Ambiente;
  readonly pretoBranco: boolean;
  /** Na tela do editor aparecem lembretes que não vão para a imagem. */
  readonly edicao: boolean;

  constructor(ctx: CanvasRenderingContext2D, folha: Caixa, amb: Ambiente, pretoBranco: boolean, edicao = false) {
    this.ctx = ctx;
    this.folha = folha;
    this.amb = amb;
    this.pretoBranco = pretoBranco;
    this.edicao = edicao;
    this.k = POR_MM / amb.mm;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  /** Do local (metros) para o papel. */
  p(m: Ponto): Ponto {
    return { x: (m.x - this.folha.x) * this.k, y: (m.y - this.folha.y) * this.k };
  }

  cor(c: string): string {
    return this.pretoBranco ? semCor(c) : c;
  }

  /** Abre um caminho por pontos em metros. */
  caminho(pontos: readonly Ponto[], fechar = false): void {
    pontos.forEach((m, i) => {
      const { x, y } = this.p(m);
      if (i === 0) this.ctx.moveTo(x, y);
      else this.ctx.lineTo(x, y);
    });
    if (fechar) this.ctx.closePath();
  }

  preencher(cor: string, regra: CanvasFillRule = 'nonzero'): void {
    this.ctx.fillStyle = this.cor(cor);
    this.ctx.fill(regra);
  }

  contornar(espessuraMm: number, cor: string = TINTA, tracejadoMm: readonly number[] = [], ponta: CanvasLineCap = 'round'): void {
    const { ctx } = this;
    ctx.lineCap = ponta;
    ctx.strokeStyle = this.cor(cor);
    ctx.lineWidth = espessuraMm * POR_MM;
    ctx.setLineDash(tracejadoMm.map((v) => v * POR_MM));
    ctx.stroke();
    ctx.lineCap = 'round';
    if (tracejadoMm.length > 0) ctx.setLineDash([]);
  }

  /** Escreve com a linha de base em x, y (unidades de papel). */
  texto(t: string, x: number, y: number, op: OpcoesDoTexto): void {
    const { ctx } = this;
    ctx.font = fonte(op.tamanhoMm * POR_MM, op.peso ?? 500, op.italico);
    ctx.textAlign = op.alinhar ?? 'left';
    ctx.textBaseline = 'alphabetic';
    if (op.halo) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.1 * POR_MM;
      ctx.strokeText(t, x, y);
    }
    ctx.fillStyle = this.cor(op.cor ?? TINTA);
    ctx.fillText(t, x, y);
  }

  /** Roda e desloca o papel para desenhar algo em torno de um ponto. */
  em(m: Ponto, graus: number, desenhar: () => void): void {
    const { x, y } = this.p(m);
    this.ctx.save();
    this.ctx.translate(x, y);
    if (graus) this.ctx.rotate((graus * Math.PI) / 180);
    desenhar();
    this.ctx.restore();
  }
}
