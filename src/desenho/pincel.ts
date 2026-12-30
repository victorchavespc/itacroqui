// Canvas com as unidades do croqui. A unidade é o décimo de milímetro de papel: a folha tem 1600 de largura
// em qualquer tela, e nenhum texto fica com tamanho abaixo do que o navegador aceita.
import { LARGURA_MM } from '../dominio/escala.ts';
import type { Caixa, Ponto } from '../dominio/geometria.ts';
import type { Ambiente } from '../dominio/papel.ts';
import type { EstiloDaImagem } from '../dominio/tipos.ts';
import { fonte } from './ambiente.ts';
import { semCor, TINTA } from './cores.ts';
import { type Textura, texturizar } from './texturas.ts';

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

/** Quanto a linha treme no estilo à mão, em milímetros de papel, e de quanto em quanto ela é dobrada. */
const TREMOR_MM = 0.34;
const DOBRA_MM = 2.2;

export interface ComoDesenhar {
  pretoBranco?: boolean;
  /** Na tela do editor aparecem lembretes que não vão para a imagem. */
  edicao?: boolean;
  estilo?: EstiloDaImagem;
}

export class Pincel {
  /** Décimos de milímetro por metro do local. */
  readonly k: number;
  readonly ctx: CanvasRenderingContext2D;
  readonly folha: Caixa;
  readonly amb: Ambiente;
  readonly pretoBranco: boolean;
  readonly edicao: boolean;
  readonly estilo: EstiloDaImagem;

  constructor(ctx: CanvasRenderingContext2D, folha: Caixa, amb: Ambiente, { pretoBranco = false, edicao = false, estilo = 'tecnico' }: ComoDesenhar = {}) {
    this.ctx = ctx;
    this.folha = folha;
    this.amb = amb;
    this.pretoBranco = pretoBranco;
    this.edicao = edicao;
    this.estilo = estilo;
    this.k = POR_MM / amb.mm;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  /** Do local (metros) para o papel. */
  p(m: Ponto): Ponto {
    return this.tremer({ x: (m.x - this.folha.x) * this.k, y: (m.y - this.folha.y) * this.k });
  }

  /**
   * No estilo à mão, o papel inteiro ondula de leve. Como a ondulação depende só do lugar, linhas que se encontram
   * continuam se encontrando, e nada treme quando a folha é redesenhada.
   */
  tremer(q: Ponto): Ponto {
    if (this.estilo !== 'mao') return q;
    const [x, y] = [q.x / POR_MM + this.folha.x / this.amb.mm, q.y / POR_MM + this.folha.y / this.amb.mm];
    const onda = (a: number, b: number) => Math.sin(a * 0.31 + 1.7 * Math.sin(b * 0.17)) * 0.62 + Math.sin(a * 0.93 + b * 0.71) * 0.38;
    const t = TREMOR_MM * POR_MM;
    return { x: q.x + t * onda(y + 11, x), y: q.y + t * onda(x, y + 5) };
  }

  /** Dobra os trechos compridos, para a ondulação aparecer também no meio deles. */
  dobrar(pontos: readonly Ponto[], fechar: boolean): readonly Ponto[] {
    if (this.estilo !== 'mao') return pontos;
    const lista = fechar ? [...pontos, pontos[0]!] : pontos;
    const passo = DOBRA_MM * this.amb.mm;
    return lista.flatMap((b, i) => {
      if (i === 0) return [b];
      const a = lista[i - 1]!;
      const n = Math.min(200, Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / passo)));
      return Array.from({ length: n }, (_, j) => ({ x: a.x + ((b.x - a.x) * (j + 1)) / n, y: a.y + ((b.y - a.y) * (j + 1)) / n }));
    });
  }

  cor(c: string): string {
    return this.pretoBranco ? semCor(c) : c;
  }

  /** Abre um caminho por pontos em metros. */
  caminho(pontos: readonly Ponto[], fechar = false): void {
    this.dobrar(pontos, fechar).forEach((m, i) => {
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

  /** Cobre o caminho atual com uma textura de piso. */
  texturizar(nome: Textura, tinta: string): void {
    texturizar(this.ctx, nome, this.cor(tinta), POR_MM, { x: -this.folha.x * this.k, y: -this.folha.y * this.k });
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
