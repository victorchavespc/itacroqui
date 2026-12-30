// O que aparece por cima da folha só enquanto se edita: seleção, alças, linhas-guia, prévia e lupa.
// Tudo aqui é em pixels, para ter sempre o mesmo tamanho na tela.
import { ambienteDe } from '../desenho/ambiente.ts';
import { contornoDoElemento } from '../desenho/elementos.ts';
import { desenharFolha } from '../desenho/folha.ts';
import { criarDesenho, lugaresParaEscolher } from './acoes.ts';
import { achar, novaParede } from '../dominio/croqui.ts';
import { type Caixa, caixaDosPontos, distancia, meio, type Ponto, soma, vezes } from '../dominio/geometria.ts';
import { caminhoDaLinha } from '../dominio/linhas.ts';
import { casasDaCalculada, temEscala } from '../dominio/medidas.ts';
import { escreverMedida } from '../dominio/numeros.ts';
import { desenhoDaCota, MARCADOR_MM } from '../dominio/papel.ts';
import { comprimento, corpoDaParede } from '../dominio/paredes.ts';
import { type Croqui, doTipo, type Elemento, podeMexer } from '../dominio/tipos.ts';
import { type Alca, alcasDe } from './alcas.ts';
import { croquiVisivel, type EstadoDoEditor } from './estado.ts';
import { paraTela, pxPorMetro, type Vista } from './vista.ts';

type Ctx = CanvasRenderingContext2D;
const AZUL = '#0a57d6';
const CINZA = '#5a6066';

export function desenharSobreposicao(ctx: Ctx, e: EstadoDoEditor): void {
  const croqui = croquiVisivel(e);
  if (!croqui) return;
  desenharNucleo(ctx, e, croqui, e.vista);
  if (e.laco) {
    const [a, b] = [paraTela(croqui, e.vista, e.laco.a), paraTela(croqui, e.vista, e.laco.b)];
    ctx.beginPath();
    ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.fillStyle = 'rgba(10,87,214,.1)';
    ctx.fill();
    tracar(ctx, 1.5, AZUL, [5, 4]);
  }
  if (e.lupa) desenharLupa(ctx, e, croqui, e.lupa);
}

function tracar(ctx: Ctx, espessura: number, cor: string, tracejado: number[] = []): void {
  ctx.setLineDash(tracejado);
  ctx.lineWidth = espessura;
  ctx.strokeStyle = cor;
  ctx.stroke();
  ctx.setLineDash([]);
}

function poligono(ctx: Ctx, pontos: readonly Ponto[], fechar = true): void {
  ctx.beginPath();
  pontos.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  if (fechar) ctx.closePath();
}

/** Afasta o contorno do desenho, para a linha azul não cobrir o traço do objeto. */
function afastar(pontos: readonly Ponto[], por: number): Ponto[] {
  const c = pontos.reduce((s, p) => soma(s, vezes(p, 1 / pontos.length)), { x: 0, y: 0 });
  return pontos.map((p) => {
    const d = Math.max(1, distancia(c, p));
    return soma(p, vezes({ x: p.x - c.x, y: p.y - c.y }, por / d));
  });
}

function desenharNucleo(ctx: Ctx, e: EstadoDoEditor, croqui: Croqui, vista: Vista): void {
  const P = (m: Ponto) => paraTela(croqui, vista, m);
  const amb = ambienteDe(croqui);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const { a, b } of e.guias) {
    poligono(ctx, [P(a), P(b)], false);
    tracar(ctx, 1.4, AZUL, [6, 4]);
  }

  const escolhidos = croqui.elementos.filter((x) => e.selecao.includes(x.id));
  for (const x of escolhidos) destacar(ctx, croqui, x, P, amb, escolhidos.length > 1);
  if (escolhidos.length > 1) {
    const pontos = escolhidos.flatMap((x) => contornoDoElemento(croqui, x, { amb }).map(P));
    if (pontos.length > 0) {
      const c = caixaDosPontos(pontos);
      ctx.beginPath();
      ctx.rect(c.x - 7, c.y - 7, c.largura + 14, c.altura + 14);
      tracar(ctx, 1.4, AZUL, [6, 5]);
    }
  }
  const opcoes = lugaresParaEscolher(e);
  if (opcoes) return desenharLugares(ctx, opcoes, P, croqui, vista);
  const unico = escolhidos.length === 1 && e.ferramenta === 'selecionar' ? escolhidos[0]! : null;
  if (unico) for (const alca of alcasDe(croqui, unico, amb, pxPorMetro(croqui, vista), e.dedo)) desenharAlca(ctx, alca, P, e.dedo);

  if (e.ferramenta !== 'selecionar') desenharPrevia(ctx, e, croqui, P);
  else if (e.alvo && e.alvo.tipo !== 'livre') marca(ctx, P(e.alvo.ponto), true);
}

/** Os lugares em que o vestígio pode estar, com as mesmas distâncias. Quem sabe qual é o certo é o Perito. */
function desenharLugares(ctx: Ctx, { lugares, escolhido, vestigio }: NonNullable<ReturnType<typeof lugaresParaEscolher>>, P: (m: Ponto) => Ponto, croqui: Croqui, vista: Vista): void {
  const refs = vestigio.amarracao!.refs.map((id) => achar(croqui, id)).filter((r) => r?.tipo === 'referencia');
  const raio = Math.max(17, MARCADOR_MM * ambienteDe(croqui).mm * pxPorMetro(croqui, vista) + 3);
  lugares.forEach((lugar, i) => {
    const p = P(lugar);
    if (i !== escolhido) {
      for (const r of refs) {
        poligono(ctx, [P(r!), p], false);
        tracar(ctx, 1.4, AZUL, [3, 5]);
      }
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, raio, 0, Math.PI * 2);
    ctx.fillStyle = i === escolhido ? AZUL : '#fff';
    ctx.fill();
    tracar(ctx, 2.6, AZUL, i === escolhido ? [] : [6, 4]);
    ctx.fillStyle = i === escolhido ? '#fff' : AZUL;
    ctx.font = '700 16px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(vestigio.numero), p.x, p.y + 1);
  });
}

function destacar(ctx: Ctx, croqui: Croqui, x: Elemento, P: (m: Ponto) => Ponto, amb: ReturnType<typeof ambienteDe>, varios: boolean): void {
  const cor = podeMexer(croqui, x) ? AZUL : CINZA;
  const tracejado = podeMexer(croqui, x) ? [] : [5, 4];
  if (x.tipo === 'linha' || x.tipo === 'cota') {
    const pontos = x.tipo === 'linha' ? caminhoDaLinha(x) : (({ p, q }) => [p, q])(desenhoDaCota(x, amb.mm));
    poligono(ctx, pontos.map(P), false);
    ctx.globalAlpha = 0.32;
    tracar(ctx, 9, cor);
    ctx.globalAlpha = 1;
    return;
  }
  const contorno = contornoDoElemento(croqui, x, { amb }).map(P);
  if (contorno.length === 0) return;
  poligono(ctx, x.tipo === 'parede' ? contorno : afastar(contorno, 4));
  if (x.tipo === 'parede' || varios) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = cor;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  tracar(ctx, 4.5, 'rgba(255,255,255,.9)');
  tracar(ctx, 2, cor, tracejado);
}

function desenharAlca(ctx: Ctx, alca: Alca, P: (m: Ponto) => Ponto, dedo: boolean): void {
  const p = P(alca.ponto);
  const r = dedo ? 9 : 6.5;
  if (alca.tipo === 'girar') {
    poligono(ctx, [P(alca.base), p], false);
    tracar(ctx, 1.6, AZUL);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    tracar(ctx, 2, AZUL);
    // Seta em volta, para não parecer mais uma bolinha.
    const s = (r + 2) * 0.48;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s, -0.4, Math.PI * 1.45);
    tracar(ctx, 1.7, AZUL);
    poligono(ctx, [{ x: p.x + s + 2.6, y: p.y - 1.5 }, { x: p.x + s * 0.9, y: p.y - s * 0.4 }, { x: p.x + s - 3, y: p.y + 0.4 }], false);
    tracar(ctx, 1.5, AZUL);
    return;
  }
  ctx.beginPath();
  if (alca.tipo === 'tamanho') ctx.rect(p.x - r * 0.85, p.y - r * 0.85, r * 1.7, r * 1.7);
  else ctx.arc(p.x, p.y, alca.tipo === 'numero' ? r + 6 : r, 0, Math.PI * 2);
  // O número do vestígio continua legível dentro da própria alça.
  if (alca.tipo !== 'numero') {
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  tracar(ctx, 2.2, AZUL, alca.tipo === 'numero' ? [4, 3] : []);
}

function marca(ctx: Ctx, p: Ponto, preso: boolean): void {
  ctx.beginPath();
  if (preso) ctx.rect(p.x - 5.5, p.y - 5.5, 11, 11);
  else ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = preso ? AZUL : '#fff';
  ctx.fill();
  tracar(ctx, 2, preso ? '#fff' : AZUL);
}

/** Como vai ficar se soltar agora. */
function desenharPrevia(ctx: Ctx, e: EstadoDoEditor, croqui: Croqui, P: (m: Ponto) => Ponto): void {
  const { inicio, alvo, ferramenta } = e;
  const a = inicio?.ponto;
  const b = alvo?.ponto;
  if (a && b && distancia(a, b) > 1e-6) {
    const parede = ferramenta === 'parede' ? novaParede(doTipo(croqui.elementos, 'parede'), a, b) : null;
    if (parede) {
      poligono(ctx, corpoDaParede(parede).map(P));
      ctx.fillStyle = 'rgba(10,87,214,.35)';
      ctx.fill();
      tracar(ctx, 1.6, AZUL);
    } else if (ferramenta === 'retangulo' || ferramenta === 'elipse') {
      const [p, q] = [P(a), P(b)];
      ctx.beginPath();
      if (ferramenta === 'retangulo') ctx.rect(p.x, p.y, q.x - p.x, q.y - p.y);
      else ctx.ellipse((p.x + q.x) / 2, (p.y + q.y) / 2, Math.abs(q.x - p.x) / 2, Math.abs(q.y - p.y) / 2, 0, 0, Math.PI * 2);
      tracar(ctx, 2, AZUL, [6, 5]);
    } else {
      const novo = criarDesenho(ferramenta, [a, b]);
      poligono(ctx, novo?.tipo === 'linha' ? caminhoDaLinha(novo).map(P) : [P(a), P(b)], false);
      tracar(ctx, 2.2, AZUL, ferramenta === 'medida' || ferramenta === 'calibrar' ? [7, 5] : []);
    }
    // Só há número para mostrar quando o croqui tem escala; e ele é calculado, daí o sinal.
    if ((parede || ferramenta === 'medida') && temEscala(croqui)) {
      etiqueta(ctx, P(meio(a, b)), `≈${escreverMedida(parede ? comprimento(parede) : distancia(a, b), casasDaCalculada(ambienteDe(croqui).mm))}`);
    }
  }
  if (a) marca(ctx, P(a), true);
  if (alvo) marca(ctx, P(alvo.ponto), alvo.tipo === 'ponto' || alvo.tipo === 'parede');
}

function etiqueta(ctx: Ctx, p: Ponto, texto: string): void {
  ctx.font = 'italic 500 15px Barlow, sans-serif';
  const l = ctx.measureText(texto).width + 16;
  ctx.beginPath();
  ctx.arc(p.x - l / 2 + 13, p.y, 13, Math.PI / 2, -Math.PI / 2);
  ctx.arc(p.x + l / 2 - 13, p.y, 13, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = AZUL;
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, p.x, p.y + 1);
}

/** Mostra ampliado, ao lado do dedo, o lugar que ele está cobrindo. */
function desenharLupa(ctx: Ctx, e: EstadoDoEditor, croqui: Croqui, dedo: Ponto): void {
  const raio = 58;
  const zoom = 2.2;
  const { vista, tela } = e;
  const alvo = e.alvo ? paraTela(croqui, vista, e.alvo.ponto) : dedo;
  let c = { x: dedo.x, y: dedo.y - 108 };
  if (c.y < raio + 6) c = { x: dedo.x + (dedo.x < tela.largura / 2 ? 112 : -112), y: Math.max(raio + 6, dedo.y - 16) };
  c.x = Math.min(Math.max(c.x, raio + 6), tela.largura - raio - 6);
  const v: Vista = { escala: vista.escala * zoom, x: c.x - (alvo.x - vista.x) * zoom, y: c.y - (alvo.y - vista.y) * zoom };
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, raio, 0, Math.PI * 2);
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--mesa');
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.scale(v.escala, v.escala);
  desenharFolha(ctx, croqui, { edicao: true });
  ctx.restore();
  desenharNucleo(ctx, e, croqui, v);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(c.x, c.y, raio, 0, Math.PI * 2);
  tracar(ctx, 5, '#fff');
  tracar(ctx, 2, '#15181b');
  ctx.restore();
}

/** Lugar que os elementos e suas alças ocupam na tela, em pixels. */
export function caixaDosElementos(e: EstadoDoEditor, ids: readonly string[]): Caixa | null {
  const croqui = croquiVisivel(e);
  if (!croqui) return null;
  const amb = ambienteDe(croqui);
  const raio = 14 / pxPorMetro(croqui, e.vista);
  const pontos = ids.flatMap((id) => {
    const x = achar(croqui, id);
    if (!x) return [];
    const alcas = ids.length === 1 && podeMexer(croqui, x) ? alcasDe(croqui, x, amb, pxPorMetro(croqui, e.vista), e.dedo) : [];
    const daAlca = ({ ponto: a }: Alca) => [soma(a, { x: raio, y: raio }), soma(a, { x: -raio, y: -raio })];
    return [...contornoDoElemento(croqui, x, { amb }), ...alcas.flatMap(daAlca)].map((m) => paraTela(croqui, e.vista, m));
  });
  return pontos.length > 0 ? caixaDosPontos(pontos) : null;
}
