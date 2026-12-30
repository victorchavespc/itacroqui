// Encaixe automático. Recebe a posição do dedo ou do mouse e devolve a posição corrigida, o motivo e as
// linhas-guia. A tolerância vem em metros, já convertida do que é confortável na tela.
import { ancoraNaFace, ancoraNoMeioFio, peNaParede, peNoMeioFio, pontosNotaveis, recuoDaFace } from './ancoras.ts';
import {
  type Caixa,
  caixaDosPontos,
  cantosGirados,
  cruzamento,
  direcao,
  distancia,
  distanciaAoSegmento,
  escalar,
  grausDe,
  type Ponto,
  projetar,
  soma,
  sub,
  vezes,
} from './geometria.ts';
import { comprimento, paraFora, prenderNaParede, sentido } from './paredes.ts';
import { type Ancora, type Croqui, doTipo, ehObjeto, type Elemento, type Parede, type Via, visivel } from './tipos.ts';
import { desenhoDaVia, maisPertoNaLinha } from './vias.ts';

export interface Guia {
  a: Ponto;
  b: Ponto;
}

export interface PontoEncaixado {
  ponto: Ponto;
  ancora?: Ancora;
  tipo: 'ponto' | 'parede' | 'angulo' | 'alinhado' | 'livre';
  guias: Guia[];
}

export interface OpcoesDoPonto {
  /** De onde a linha sai: liga o encaixe em ângulos de 45° e no pé da perpendicular. */
  origem?: Ponto;
  ancoraDaOrigem?: Ancora;
  ignorar?: readonly string[];
  /** Gruda nas direções de 45 em 45 graus a partir da origem. */
  angulos?: boolean;
  /** Só gruda em paredes (posição de vestígio). */
  soParedes?: boolean;
}

const EIXOS: Ponto[] = [0, 45, 90, 135].map((g) => ({ x: Math.cos((g * Math.PI) / 180), y: Math.sin((g * Math.PI) / 180) }));

const pequeno = (e: Elemento, tol: number): boolean => (e.tipo === 'simbolo' || e.tipo === 'vestigio') && Math.max(e.largura, e.altura) < 1.5 * tol;

export function encaixarPonto(croqui: Croqui, bruto: Ponto, tol: number, op: OpcoesDoPonto = {}): PontoEncaixado {
  const alvos = croqui.elementos.filter((e) => visivel(croqui, e) && !op.ignorar?.includes(e.id));
  const notaveis = op.soParedes
    ? []
    : alvos.flatMap((e) =>
        // Num símbolo pequeno, como um poste ou uma placa, não dá para mirar no canto: vale o centro.
        e.tipo === 'cota' || e.tipo === 'texto' ? [] : pontosNotaveis(croqui.elementos, e).flatMap((p) => (p.chave !== 'c' && pequeno(e, tol) ? [] : [{ p, e }])),
      );

  // 1. Cantos e centros. O canto interno da parede ganha do externo.
  let melhor: { d: number; ponto: Ponto; ancora: Ancora } | null = null;
  for (const { p, e } of notaveis) {
    const externo = p.chave === 'ae' || p.chave === 'be';
    const d = distancia(p, bruto) * (externo ? 1.6 : 1);
    if (d < tol && (!melhor || d < melhor.d - 1e-9)) melhor = { d, ponto: { x: p.x, y: p.y }, ancora: { id: e.id, ponto: p.chave } };
  }
  if (melhor) return { ponto: melhor.ponto, ancora: melhor.ancora, tipo: 'ponto', guias: [] };

  // 2. Faces de parede.
  const paredes = alvos.filter((e): e is Parede => e.tipo === 'parede');
  let face: { d: number; w: Parede; p: Ponto } | null = null;
  for (const w of paredes) {
    const p = peNaParede(w, bruto);
    const d = distancia(p, bruto);
    if (d < tol && (!face || d < face.d)) face = { d, w, p };
  }
  if (face) {
    const { w, p } = face;
    const mesmaParede = op.ancoraDaOrigem?.id === w.id;
    if (op.origem && !mesmaParede) {
      if (op.angulos) {
        const recuo = vezes(paraFora(w), recuoDaFace(w, bruto));
        for (const eixo of EIXOS) {
          const c = cruzamento(op.origem, eixo, soma(w.a, recuo), sentido(w));
          if (c && distancia(c, p) < tol * 1.5) return { ponto: c, ancora: ancoraNaFace(w, c), tipo: 'parede', guias: [] };
        }
      }
      const pe = peNaParede(w, op.origem);
      if (distancia(pe, p) < tol * 1.5) return { ponto: pe, ancora: { id: w.id, ponto: 'pe' }, tipo: 'parede', guias: [] };
    }
    return { ponto: p, ancora: ancoraNaFace(w, p), tipo: 'parede', guias: [] };
  }
  if (op.soParedes) return { ponto: bruto, tipo: 'livre', guias: [] };

  // Meio-fio e borda de pista.
  let fio: { v: Via; m: ReturnType<typeof peNoMeioFio> } | null = null;
  for (const v of alvos) {
    if (v.tipo !== 'via') continue;
    const m = peNoMeioFio(v, bruto);
    if (m.distancia < tol && (!fio || m.distancia < fio.m.distancia)) fio = { v, m };
  }
  if (fio) {
    const { v, m } = fio;
    if (op.origem) {
      // Em linha reta até o meio-fio, a medida é a menor distância até ele.
      const pe = maisPertoNaLinha(desenhoDaVia(v).bordas[m.borda]!, op.origem);
      if (distancia(pe.ponto, m.ponto) < tol * 1.5 && pe.distancia > tol) return { ponto: pe.ponto, ancora: { id: v.id, ponto: `pe${m.borda}` }, tipo: 'parede', guias: [] };
    }
    return { ponto: m.ponto, ancora: ancoraNoMeioFio(v, m.borda, m.t), tipo: 'parede', guias: [] };
  }

  // 3. Direções de 45 em 45 graus, parando na altura de um canto já desenhado.
  if (op.angulos && op.origem && distancia(op.origem, bruto) > tol) {
    const o = op.origem;
    let direto: { d: number; p: Ponto; eixo: Ponto } | null = null;
    for (const eixo of EIXOS) {
      const p = soma(o, vezes(eixo, escalar(sub(bruto, o), eixo)));
      const d = distancia(p, bruto);
      if (d < tol && (!direto || d < direto.d)) direto = { d, p, eixo };
    }
    if (direto) {
      const { eixo } = direto;
      let parada: { d: number; p: Ponto; guia: Guia } | null = null;
      for (const { p: n } of notaveis) {
        for (const alinhamento of [EIXOS[0]!, EIXOS[2]!]) {
          const c = cruzamento(o, eixo, n, alinhamento);
          if (!c) continue;
          const d = distancia(c, direto.p);
          if (d < tol && distancia(c, o) > tol && (!parada || d < parada.d)) parada = { d, p: c, guia: { a: { x: n.x, y: n.y }, b: c } };
        }
      }
      return { ponto: parada?.p ?? direto.p, tipo: 'angulo', guias: parada ? [parada.guia] : [] };
    }
  }

  // 4. Na mesma linha ou coluna de um canto.
  const x = maisPerto(notaveis.map(({ p }) => p), (p) => Math.abs(p.x - bruto.x), tol * 0.6);
  const y = maisPerto(notaveis.map(({ p }) => p), (p) => Math.abs(p.y - bruto.y), tol * 0.6);
  if (x || y) {
    const ponto = { x: x ? x.x : bruto.x, y: y ? y.y : bruto.y };
    const guias = [x, y].flatMap((n) => (n ? [{ a: { x: n.x, y: n.y }, b: ponto }] : []));
    return { ponto, tipo: 'alinhado', guias };
  }
  return { ponto: bruto, tipo: 'livre', guias: [] };
}

function maisPerto<T>(itens: readonly T[], medir: (t: T) => number, limite: number): T | null {
  let achado: T | null = null;
  let menor = limite;
  for (const t of itens) {
    const d = medir(t);
    if (d < menor) {
      menor = d;
      achado = t;
    }
  }
  return achado;
}

export interface Retangulo {
  x: number;
  y: number;
  largura: number;
  altura: number;
  giro: number;
}

export interface Correcao {
  dx: number;
  dy: number;
  guias: Guia[];
}

const reto = (graus: number): boolean => {
  const resto = ((graus % 90) + 90) % 90;
  return resto < 0.5 || resto > 89.5;
};

/** Encosta um objeto na parede e alinha com os outros. Devolve quanto falta andar. */
export function encaixarObjeto(croqui: Croqui, r: Retangulo, tol: number, ignorar: readonly string[]): Correcao {
  let centro: Ponto = { x: r.x, y: r.y };
  const correcoes: Ponto[] = [];

  // Paredes: no máximo duas, para caber no canto do cômodo.
  for (let vez = 0; vez < 2; vez++) {
    let melhor: { d: number; ir: Ponto; n: Ponto } | null = null;
    for (const w of doTipo(croqui.elementos, 'parede')) {
      if (!visivel(croqui, w) || ignorar.includes(w.id)) continue;
      const relativo = r.giro - grausDe(sentido(w));
      if (!reto(relativo)) continue;
      const deitado = Math.round((((relativo % 180) + 180) % 180) / 90) % 2 === 0;
      const meiaFrente = (deitado ? r.altura : r.largura) / 2;
      const meiaLado = (deitado ? r.largura : r.altura) / 2;
      const fora = paraFora(w);
      const t = projetar(centro, w.a, w.b).t * comprimento(w);
      if (t < -meiaLado || t > comprimento(w) + meiaLado) continue;
      for (const [origem, n] of [[w.a, vezes(fora, -1)], [soma(w.a, vezes(fora, w.espessura)), fora]] as const) {
        const vao = escalar(sub(centro, origem), n) - meiaFrente;
        if (escalar(sub(centro, origem), n) <= 0 || Math.abs(vao) >= tol) continue;
        if (correcoes.some((c) => Math.abs(escalar(direcao({ x: 0, y: 0 }, c), n)) > 0.1)) continue;
        if (!melhor || Math.abs(vao) < melhor.d) melhor = { d: Math.abs(vao), ir: vezes(n, -vao), n };
      }
    }
    if (!melhor) break;
    centro = soma(centro, melhor.ir);
    // Guarda a direção mesmo quando já está encostado, para não corrigir duas vezes na mesma.
    correcoes.push(melhor.d < 1e-9 ? vezes(melhor.n, 1e-9) : melhor.ir);
  }

  const guias: Guia[] = [];
  if (reto(r.giro)) {
    const caixa = caixaDosPontos(cantosGirados(centro, r.largura, r.altura, r.giro));
    const outras = croqui.elementos.flatMap((e) =>
      ehObjeto(e) && e.tipo !== 'imagem' && e.tipo !== 'vestigio' && visivel(croqui, e) && !ignorar.includes(e.id) && reto(e.giro)
        ? [caixaDosPontos(cantosGirados(e, e.largura, e.altura, e.giro))]
        : [],
    );
    const presoEm = (eixo: Ponto) => correcoes.some((c) => Math.abs(escalar(direcao({ x: 0, y: 0 }, c), eixo)) > 0.1);
    const ax = presoEm({ x: 1, y: 0 }) ? null : alinhar(caixa, outras, 'x', tol * 0.5);
    const ay = presoEm({ x: 0, y: 1 }) ? null : alinhar(caixa, outras, 'y', tol * 0.5);
    if (ax) {
      centro = { ...centro, x: centro.x + ax.ir };
      const y1 = Math.min(caixa.y, ax.outra.y);
      const y2 = Math.max(caixa.y + caixa.altura, ax.outra.y + ax.outra.altura);
      guias.push({ a: { x: ax.linha, y: y1 }, b: { x: ax.linha, y: y2 } });
    }
    if (ay) {
      centro = { ...centro, y: centro.y + ay.ir };
      const x1 = Math.min(caixa.x, ay.outra.x);
      const x2 = Math.max(caixa.x + caixa.largura, ay.outra.x + ay.outra.largura);
      guias.push({ a: { x: x1, y: ay.linha }, b: { x: x2, y: ay.linha } });
    }
  }
  return { dx: centro.x - r.x, dy: centro.y - r.y, guias };
}

function alinhar(caixa: Caixa, outras: Caixa[], eixo: 'x' | 'y', tol: number): { ir: number; linha: number; outra: Caixa } | null {
  const lado = eixo === 'x' ? 'largura' : 'altura';
  const marcas = (c: Caixa) => [c[eixo], c[eixo] + c[lado] / 2, c[eixo] + c[lado]];
  let melhor: { ir: number; linha: number; outra: Caixa } | null = null;
  for (const outra of outras) {
    for (const [i, alvo] of marcas(outra).entries()) {
      for (const [j, minha] of marcas(caixa).entries()) {
        // Centro só alinha com centro; borda só com borda.
        if ((i === 1) !== (j === 1)) continue;
        const ir = alvo - minha;
        if (Math.abs(ir) < tol && (!melhor || Math.abs(ir) < Math.abs(melhor.ir))) melhor = { ir, linha: alvo, outra };
      }
    }
  }
  return melhor;
}

/** Parede mais próxima e posição para uma porta ou janela. Gruda no meio da parede. */
export function encaixarAbertura(croqui: Croqui, p: Ponto, largura: number, tol: number): { parede: string; posicao: number; distancia: number } | null {
  let melhor: { w: Parede; d: number } | null = null;
  for (const w of doTipo(croqui.elementos, 'parede')) {
    if (!visivel(croqui, w)) continue;
    const eixo = vezes(paraFora(w), w.espessura / 2);
    const d = distanciaAoSegmento(p, soma(w.a, eixo), soma(w.b, eixo));
    if (!melhor || d < melhor.d - 1e-6) melhor = { w, d };
  }
  if (!melhor) return null;
  const { w, d } = melhor;
  const total = comprimento(w);
  const livre = projetar(p, w.a, w.b).t * total;
  const posicao = Math.abs(livre - total / 2) < tol ? total / 2 : livre;
  return { parede: w.id, posicao: prenderNaParede(w, posicao, largura), distancia: d };
}

/**
 * Encosta um cômodo em outro. Duas paredes de costas uma para a outra viram uma só (a face interna de uma
 * coincide com a externa da outra); duas viradas para o mesmo lado ficam alinhadas.
 */
export function encaixarParedes(croqui: Croqui, ids: readonly string[], d: Ponto, tol: number): Correcao {
  const paredes = doTipo(croqui.elementos, 'parede');
  const moveis = paredes.filter((w) => ids.includes(w.id));
  const fixas = paredes.filter((w) => !ids.includes(w.id) && visivel(croqui, w));
  let total: Ponto = { x: 0, y: 0 };
  const guias: Guia[] = [];
  const usados: Ponto[] = [];
  for (let vez = 0; vez < 2; vez++) {
    let melhor: { ir: Ponto; d: number; n: Ponto; m: Parede; f: Parede } | null = null;
    for (const m of moveis) {
      const n = paraFora(m);
      if (usados.some((u) => Math.abs(escalar(u, n)) > 0.5)) continue;
      for (const f of fixas) {
        const lado = escalar(paraFora(f), n);
        if (Math.abs(lado) < 0.999) continue;
        const alvo = lado < 0 ? soma(f.a, vezes(paraFora(f), f.espessura)) : f.a;
        const falta = escalar(sub(alvo, soma(soma(m.a, d), total)), n);
        // Parede alinhada só interessa se as duas estiverem por perto.
        const perto = Math.min(...[m.a, m.b].map((p) => distanciaAoSegmento(soma(soma(p, d), total), f.a, f.b))) < tol * 12;
        if (Math.abs(falta) < tol && perto && (!melhor || Math.abs(falta) < melhor.d)) melhor = { ir: vezes(n, falta), d: Math.abs(falta), n, m, f };
      }
    }
    if (!melhor) break;
    total = soma(total, melhor.ir);
    usados.push(melhor.n);
    guias.push({ a: melhor.f.a, b: melhor.f.b });
  }
  return { dx: total.x, dy: total.y, guias };
}
