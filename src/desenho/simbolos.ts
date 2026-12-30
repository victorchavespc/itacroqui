// Desenha um símbolo da biblioteca com linhas de espessura constante no papel.
import { acharSimbolo, arteDoSimbolo, type Simbolo } from '../biblioteca/biblioteca.ts';
import { achatar } from '../biblioteca/contorno.ts';
import type { DesenhoVetorial, Traco } from '../biblioteca/svg.ts';
import type { Ponto } from '../dominio/geometria.ts';
import { TRACO_MM } from '../dominio/papel.ts';
import type { CorDeObjeto } from '../dominio/tipos.ts';
import { COR_DO_OBJETO, LINHA_NO_PRETO, TINTA } from './cores.ts';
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

const pontos = new WeakMap<DesenhoVetorial, ReturnType<typeof achatar>[]>();

function pontosDe(desenho: DesenhoVetorial): ReturnType<typeof achatar>[] {
  let lista = pontos.get(desenho);
  if (!lista) pontos.set(desenho, (lista = desenho.tracos.map((t) => achatar(t.d, t.matriz))));
  return lista;
}

/** Os mesmos traços com a linha tremida. */
function tremidos(pincel: Pincel, desenho: DesenhoVetorial, m: DOMMatrix): Path2D[] {
  const em = (q: Ponto): Ponto => ({ x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f });
  return pontosDe(desenho).map((partes) => {
    const caminho = new Path2D();
    for (const { pontos: lista, fechado } of partes) {
      const inteira = (fechado ? [...lista, lista[0]!] : lista).map(em);
      inteira.forEach((q, i) => {
        const antes = inteira[i - 1];
        const n = antes ? Math.min(60, Math.max(1, Math.round(Math.hypot(q.x - antes.x, q.y - antes.y) / (2.2 * POR_MM)))) : 1;
        for (let j = 1; j <= n; j++) {
          const r = pincel.tremer(antes ? { x: antes.x + ((q.x - antes.x) * j) / n, y: antes.y + ((q.y - antes.y) * j) / n } : q);
          if (i === 0) caminho.moveTo(r.x, r.y);
          else caminho.lineTo(r.x, r.y);
        }
      });
      if (fechado) caminho.closePath();
    }
    return caminho;
  });
}

// ---------------------------------------------------------------- cores do estilo realista

/** O que fica em pé faz sombra; o que está pintado ou caído no piso, não. */
const COM_SOMBRA = new Set(['veiculos', 'animais', 'quarto', 'sala', 'cozinha', 'banheiro', 'outros']);
const EM_PE = new Set(['arvore', 'poste', 'cone', 'edificacao', 'ponto-de-onibus', 'defensa-metalica']);
const temSombra = (s: Simbolo | undefined): boolean => !!s && (COM_SOMBRA.has(s.categoria) || EM_PE.has(s.id));

export const LATARIA = '#d9dde0';
const VIDRO = '#46555f';
const DO_LOCAL: Record<string, readonly [string, string]> = {
  veiculos: ['#eceeef', VIDRO],
  quarto: ['#efe3cd', '#c9d3dc'],
  sala: ['#e6dac6', '#b9c4cc'],
  cozinha: ['#eef0f0', '#c2c9cc'],
  banheiro: ['#f7f9fa', '#cfe0e8'],
  outros: ['#e2d8c4', '#c4c9cb'],
  aberturas: ['#c79a68', '#bcd6e4'],
};

function fundoReal(t: Traco, s: Simbolo | undefined): string {
  if (t.real) return t.real;
  if (t.pintura) return LATARIA;
  const [branco, cinza] = DO_LOCAL[s?.categoria ?? ''] ?? [t.fundo!, t.fundo!];
  return t.fundo === '#fff' ? branco : t.fundo === '#e6e7e6' ? cinza : t.fundo!;
}

export interface Aparencia {
  cor?: CorDeObjeto;
  /** Texto no meio do símbolo, como o número da placa de velocidade. */
  escrito?: string;
  /** Sem sombra nem brilho: na vista 3D eles vêm da luz da cena. */
  chapado?: boolean;
}

/**
 * Desenha o símbolo ocupando o retângulo de `largura` por `altura`, em unidades de papel. A matriz leva
 * desse retângulo (com origem no canto) até a folha.
 */
export function desenharSimbolo(pincel: Pincel, id: string, largura: number, altura: number, matriz: DOMMatrix, { cor, escrito, chapado = false }: Aparencia = {}): void {
  const arte = arteDoSimbolo(id);
  const simbolo = acharSimbolo(id);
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
  const real = pincel.estilo === 'realista';
  const lista =
    pincel.estilo === 'mao'
      ? tremidos(pincel, desenho, local)
      : caminhosDe(desenho).map((original) => {
          const caminho = new Path2D();
          caminho.addPath(original, local);
          return caminho;
        });
  if (real && !chapado && temSombra(simbolo)) sombra(pincel, desenho, lista);
  lista.forEach((caminho, i) => {
    const t = desenho.tracos[i]!;
    const pintado = t.pintura && cor;
    if (t.fundo) {
      ctx.fillStyle = pincel.cor(pintado ? COR_DO_OBJETO[cor] : real ? fundoReal(t, simbolo) : t.fundo);
      ctx.fill(caminho, t.regra);
      if (real && !chapado && t.pintura && simbolo?.categoria === 'veiculos') brilho(pincel, caminho, t.regra, largura, matriz);
    }
    if (t.linha) {
      const detalhe = cor === 'preto' && !t.fundo && t.linha === TINTA;
      // A parte pintada que é só linha, como o quadro da bicicleta, recebe a cor nela mesma.
      const tinta = pintado && !t.fundo && cor !== 'branco' ? COR_DO_OBJETO[cor] : detalhe ? LINHA_NO_PRETO : real && t.linhaReal ? t.linhaReal : t.linha;
      ctx.strokeStyle = pincel.cor(tinta);
      ctx.lineWidth = Math.max(linha * t.espessura * (real && t.fundo ? 0.6 : 1), 0.12) * POR_MM;
      ctx.setLineDash(t.tracejado?.map((v) => v * linha * POR_MM) ?? []);
      ctx.stroke(caminho);
    }
  });
  ctx.setLineDash([]);
  if (escrito && simbolo?.escrito) escrever(pincel, escrito, simbolo.escrito.tamanho, largura, altura, matriz);
}

function escrever(pincel: Pincel, texto: string, tamanho: number, largura: number, altura: number, m: DOMMatrix): void {
  const { ctx } = pincel;
  // Texto comprido encolhe até caber na largura do desenho.
  const cabe = (largura * 0.66) / POR_MM / Math.max(0.001, pincel.amb.medirTexto(texto, 1, 700));
  const tamanhoMm = Math.min((tamanho * altura) / POR_MM, cabe);
  ctx.save();
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  pincel.texto(texto, largura / 2, altura / 2 + tamanhoMm * 0.35 * POR_MM, { tamanhoMm, peso: 700, alinhar: 'center' });
  ctx.restore();
}

/** Sombra curta e sem direção de sol: só separa o objeto do piso. */
function sombra(pincel: Pincel, desenho: DesenhoVetorial, lista: readonly Path2D[]): void {
  const { ctx } = pincel;
  const inteiro = new Path2D();
  lista.forEach((c, i) => desenho.tracos[i]!.fundo && inteiro.addPath(c));
  // A sombra do canvas é medida em pixels da tela, e não nas unidades da folha.
  const escala = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.38)';
  ctx.shadowBlur = 1.5 * POR_MM * escala;
  ctx.shadowOffsetX = 0.35 * POR_MM * escala;
  ctx.shadowOffsetY = 0.55 * POR_MM * escala;
  ctx.fillStyle = '#777';
  ctx.fill(inteiro);
  ctx.restore();
}

/** Lataria arredondada: clara no meio e escura nos lados. */
function brilho(pincel: Pincel, caminho: Path2D, regra: CanvasFillRule, largura: number, m: DOMMatrix): void {
  const { ctx } = pincel;
  const g = ctx.createLinearGradient(m.e, m.f, m.e + m.a * largura, m.f + m.b * largura);
  for (const [onde, cor] of [[0, 'rgb(0 0 0 / 0.3)'], [0.2, 'rgb(0 0 0 / 0)'], [0.42, 'rgb(255 255 255 / 0.24)'], [0.7, 'rgb(0 0 0 / 0)'], [1, 'rgb(0 0 0 / 0.34)']] as const) g.addColorStop(onde, cor);
  ctx.fillStyle = g;
  ctx.fill(caminho, regra);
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
