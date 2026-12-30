// Desenha um símbolo da biblioteca com linhas de espessura constante no papel.
import { arteDoSimbolo } from '../biblioteca/biblioteca.ts';
import type { DesenhoVetorial } from '../biblioteca/svg.ts';
import { TRACO_MM } from '../dominio/papel.ts';
import { abrirImagem, imagemAberta } from './imagens.ts';
import { type Pincel, POR_MM } from './pincel.ts';

const caminhos = new WeakMap<DesenhoVetorial, Path2D[]>();

function caminhosDe(desenho: DesenhoVetorial): Path2D[] {
  let lista = caminhos.get(desenho);
  if (!lista) {
    lista = desenho.tracos.map((t) => {
      const p = new Path2D();
      p.addPath(new Path2D(t.d), new DOMMatrix(t.matriz));
      return p;
    });
    caminhos.set(desenho, lista);
  }
  return lista;
}

/**
 * Desenha o símbolo ocupando o retângulo de `largura` por `altura`, em unidades de papel. A matriz leva
 * desse retângulo (com origem no canto) até a folha.
 */
export function desenharSimbolo(pincel: Pincel, id: string, largura: number, altura: number, matriz: DOMMatrix): void {
  const arte = arteDoSimbolo(id);
  const { ctx } = pincel;
  if (!arte) return simboloDesconhecido(pincel, largura, altura, matriz);
  if (arte.tipo === 'imagem') {
    const chave = `simbolo:${id}`;
    const img = imagemAberta(chave, pincel.pretoBranco);
    if (!img) {
      void abrirImagem(chave, arte.endereco);
      return;
    }
    ctx.save();
    ctx.transform(matriz.a, matriz.b, matriz.c, matriz.d, matriz.e, matriz.f);
    ctx.drawImage(img, 0, 0, largura, altura);
    ctx.restore();
    return;
  }
  const { desenho } = arte;
  const local = matriz.scale(largura / desenho.largura, altura / desenho.altura).translate(-desenho.x, -desenho.y);
  // Nos muito pequenos a linha afina um pouco, para o desenho não virar um borrão.
  const linha = TRACO_MM * Math.min(1, Math.max(0.55, Math.max(largura, altura) / POR_MM / 9));
  caminhosDe(desenho).forEach((original, i) => {
    const t = desenho.tracos[i]!;
    const caminho = new Path2D();
    caminho.addPath(original, local);
    if (t.fundo) {
      ctx.fillStyle = pincel.cor(t.fundo);
      ctx.fill(caminho, t.regra);
    }
    if (t.linha) {
      ctx.strokeStyle = pincel.cor(t.linha);
      ctx.lineWidth = Math.max(linha * t.espessura, 0.12) * POR_MM;
      ctx.setLineDash(t.tracejado?.map((v) => v * linha * POR_MM) ?? []);
      ctx.stroke(caminho);
    }
  });
  ctx.setLineDash([]);
}

/** Croqui feito com um símbolo que não existe mais na biblioteca: mostra o lugar, sem inventar o desenho. */
function simboloDesconhecido(pincel: Pincel, largura: number, altura: number, matriz: DOMMatrix): void {
  const caixa = new Path2D();
  caixa.rect(0, 0, largura, altura);
  caixa.moveTo(0, 0);
  caixa.lineTo(largura, altura);
  caixa.moveTo(largura, 0);
  caixa.lineTo(0, altura);
  const caminho = new Path2D();
  caminho.addPath(caixa, matriz);
  pincel.ctx.strokeStyle = '#7b8187';
  pincel.ctx.lineWidth = 2;
  pincel.ctx.stroke(caminho);
}
