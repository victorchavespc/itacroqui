// Paredes. A linha de a até b é a face INTERNA, a que a trena mede; a espessura cresce para o outro lado.
// Paredes que terminam no mesmo ponto formam um canto e se movem juntas.
import {
  areaComSinal,
  cruzamento,
  direcao,
  distancia,
  escalar,
  esquerda,
  mesmoPonto,
  type Ponto,
  projetar,
  soma,
  sub,
  vetorial,
  vezes,
} from './geometria.ts';
import type { Abertura, Medida, Parede } from './tipos.ts';

export const ESPESSURA_PADRAO = 0.15;

export const comprimento = (w: Parede): number => distancia(w.a, w.b);
export const sentido = (w: Parede): Ponto => direcao(w.a, w.b);
/** Direção para onde a espessura cresce. */
export const paraFora = (w: Parede): Ponto => vezes(esquerda(sentido(w)), w.lado);
export const medidaDigitada = (m: Medida): boolean => m.tipo !== 'calculada';

/** Cantos do corpo da parede: a e b na face interna, depois b e a na externa. */
export function corpoDaParede(w: Parede): [Ponto, Ponto, Ponto, Ponto] {
  const fora = vezes(paraFora(w), w.espessura);
  return [w.a, w.b, soma(w.b, fora), soma(w.a, fora)];
}

/** Preenche o vão que sobra na quina quando a espessura das duas paredes cresce para fora. */
export function quinas(paredes: readonly Parede[]): Ponto[][] {
  const saida: Ponto[][] = [];
  for (let i = 0; i < paredes.length; i++) {
    for (let j = i + 1; j < paredes.length; j++) {
      const v = paredes[i]!;
      const w = paredes[j]!;
      for (const canto of [v.a, v.b]) {
        if (!mesmoPonto(canto, w.a) && !mesmoPonto(canto, w.b)) continue;
        const pv = soma(canto, vezes(paraFora(v), v.espessura));
        const pw = soma(canto, vezes(paraFora(w), w.espessura));
        const bico = cruzamento(pv, sentido(v), pw, sentido(w));
        if (!bico || distancia(bico, canto) > 4 * Math.max(v.espessura, w.espessura)) continue;
        saida.push([canto, pv, bico, pw]);
      }
    }
  }
  return saida;
}

type Lado = 'a' | 'b';
interface Extremo {
  id: string;
  lado: Lado;
}
const chave = (id: string, lado: Lado) => `${id}:${lado}`;

function extremosEm(paredes: readonly Parede[], p: Ponto): Extremo[] {
  return paredes.flatMap((w) => (['a', 'b'] as const).filter((l) => mesmoPonto(w[l], p)).map((lado) => ({ id: w.id, lado })));
}

/**
 * Pontas de outras paredes encostadas nesta: as que terminam nela (em T) e as coladas de costas para ela, como
 * a parede entre dois cômodos vizinhos, que é desenhada uma vez por cada um.
 */
function extremosApoiados(paredes: readonly Parede[], w: Parede): Extremo[] {
  const fora = paraFora(w);
  return paredes.flatMap((v) => {
    if (v.id === w.id) return [];
    const pontas = (['a', 'b'] as const).map((lado) => {
      const altura = escalar(sub(v[lado], w.a), fora);
      return { lado, t: projetar(v[lado], w.a, w.b).t, altura, encosta: altura > -0.002 && altura < w.espessura + 0.002 };
    });
    const [a, b] = pontas as [(typeof pontas)[0], (typeof pontas)[0]];
    const colada = a.encosta && b.encosta && Math.min(a.altura, b.altura) > 0.002 && Math.max(a.t, b.t) > 1e-6 && Math.min(a.t, b.t) < 1 - 1e-6;
    return pontas
      .filter((p) => colada || (p.encosta && p.t > -1e-6 && p.t < 1 + 1e-6 && !mesmoPonto(v[p.lado], w.a) && !mesmoPonto(v[p.lado], w.b)))
      .flatMap((p) => extremosEm(paredes, v[p.lado]));
  });
}

function aplicar(paredes: readonly Parede[], movidos: ReadonlySet<string>, delta: Ponto): Parede[] {
  return paredes.map((w) => {
    const a = movidos.has(chave(w.id, 'a'));
    const b = movidos.has(chave(w.id, 'b'));
    if (!a && !b) return w;
    return { ...w, a: a ? soma(w.a, delta) : w.a, b: b ? soma(w.b, delta) : w.b };
  });
}

/**
 * Pontas que andam quando a ponta b da parede editada anda. Cada parede alcançada vai inteira, com as que se
 * apoiam nela. A paralela ao movimento estica quando a outra ponta está presa ao que fica parado; havendo
 * escolha, estica a que não tem medida digitada.
 */
function propagar(paredes: readonly Parede[], editada: Parede, delta: Ponto): Set<string> {
  const d = direcao({ x: 0, y: 0 }, delta);
  const paralela = (w: Parede) => Math.abs(vetorial(sentido(w), d)) < 0.02;
  const achar = (id: string) => paredes.find((v) => v.id === id)!;
  const esticam = new Set<string>();
  for (;;) {
    /** Cada ponta que anda e a ponta que a levou. */
    const levou = new Map<string, { id: string; de: string | null }>();
    const fila: Extremo[] = [];
    const incluir = (e: Extremo, de: string | null) => {
      const k = chave(e.id, e.lado);
      if (e.id === editada.id || levou.has(k)) return;
      levou.set(k, { id: e.id, de });
      fila.push(e);
    };
    const inteira = (w: Parede) => levou.has(chave(w.id, 'a')) && levou.has(chave(w.id, 'b'));
    const presas: string[] = [];
    extremosEm(paredes, editada.b).forEach((e) => incluir(e, null));
    while (fila.length > 0) {
      const e = fila.shift()!;
      if (esticam.has(e.id)) continue;
      const w = achar(e.id);
      const k = chave(e.id, e.lado);
      const outra = w[e.lado === 'a' ? 'b' : 'a'];
      if (mesmoPonto(outra, editada.a)) {
        presas.push(k);
        continue;
      }
      extremosEm(paredes, outra).forEach((x) => incluir(x, k));
      if (inteira(w)) extremosApoiados(paredes, w).forEach((x) => incluir(x, k));
    }

    const caminho = (k: string): Parede[] => {
      const { id, de } = levou.get(k)!;
      return [...(de ? caminho(de) : []), achar(id)];
    };
    const noCaminho = presas.map((k) => caminho(k).filter((w) => paralela(w) && !esticam.has(w.id))).find((c) => c.length > 0);
    // Uma divisória entre a parede que anda e outra que fica parada também precisa esticar.
    const entreParedes = paredes.find(
      (w) => paralela(w) && inteira(w) && !esticam.has(w.id) && paredes.some((q) => !paralela(q) && !inteira(q) && extremosApoiados(paredes, q).some((e) => e.id === w.id)),
    );
    const estica = noCaminho ? (noCaminho.find((w) => !medidaDigitada(w.medida)) ?? noCaminho[0]) : entreParedes;
    if (!estica) return new Set(levou.keys());
    esticam.add(estica.id);
  }
}

/** Muda o comprimento de uma parede. A ponta a fica onde está; a ponta b e o que depende dela andam. */
export function definirComprimento(paredes: readonly Parede[], id: string, novo: number): Parede[] {
  const w = paredes.find((v) => v.id === id);
  if (!w) return [...paredes];
  const delta = vezes(sentido(w), novo - comprimento(w));
  if (Math.hypot(delta.x, delta.y) < 1e-9) return [...paredes];
  const resultado = aplicar(paredes, propagar(paredes, w, delta), delta);
  // A conta em ponto flutuante pode deixar sobra; a parede editada tem de ficar com a medida exata.
  return resultado.map((v) => (v.id === id ? { ...v, b: soma(v.a, vezes(sentido(w), novo)) } : v));
}

export interface ResultadoDoMovimento {
  paredes: Parede[];
  /** Paredes com medida digitada que mudariam de tamanho. Se houver, o movimento não deve ser feito. */
  impedidas: Parede[];
}

function conferir(antes: readonly Parede[], depois: Parede[]): ResultadoDoMovimento {
  const impedidas = antes.filter((w, i) => medidaDigitada(w.medida) && Math.abs(comprimento(w) - comprimento(depois[i]!)) > 0.0005);
  return { paredes: depois, impedidas };
}

/** Move o canto onde está a ponta indicada, com todas as paredes que chegam nele. */
export function moverCanto(paredes: readonly Parede[], id: string, lado: Lado, destino: Ponto): ResultadoDoMovimento {
  const w = paredes.find((v) => v.id === id);
  if (!w) return { paredes: [...paredes], impedidas: [] };
  const movidos = new Set(extremosEm(paredes, w[lado]).map((e) => chave(e.id, e.lado)));
  return conferir(paredes, aplicar(paredes, movidos, sub(destino, w[lado])));
}

/** Esta parede está ligada a alguma outra, por canto ou por apoio? */
export function temVizinhas(paredes: readonly Parede[], id: string): boolean {
  const w = paredes.find((v) => v.id === id);
  if (!w) return false;
  return paredes.some(
    (v) =>
      v.id !== id &&
      (mesmoPonto(v.a, w.a) || mesmoPonto(v.a, w.b) || mesmoPonto(v.b, w.a) || mesmoPonto(v.b, w.b)),
  );
}

/**
 * Arrasta paredes. Uma parede sozinha vai para qualquer lado; uma parede ligada a outras só anda de lado,
 * e as vizinhas esticam ou encolhem. O cômodo inteiro anda sozinho, sem puxar o cômodo ao lado.
 */
export function moverParedes(paredes: readonly Parede[], ids: readonly string[], delta: Ponto): ResultadoDoMovimento {
  const escolhidas = paredes.filter((w) => ids.includes(w.id));
  if (escolhidas.length === 0) return { paredes: [...paredes], impedidas: [] };
  let d = delta;
  if (escolhidas.length === 1 && temVizinhas(paredes, escolhidas[0]!.id)) {
    const n = paraFora(escolhidas[0]!);
    d = vezes(n, escalar(delta, n));
  }
  const movidos = new Set<string>();
  for (const w of escolhidas) {
    for (const p of [w.a, w.b]) extremosEm(paredes, p).forEach((e) => movidos.add(chave(e.id, e.lado)));
    if (voltaFechada(paredes, w.id)?.ids.every((id) => ids.includes(id))) continue;
    extremosApoiados(paredes, w).forEach((e) => movidos.add(chave(e.id, e.lado)));
  }
  return conferir(paredes, aplicar(paredes, movidos, d));
}

function alcancar(paredes: readonly Parede[], id: string, vizinhas: (w: Parede) => { id: string }[]): Parede[] {
  const achadas = new Set<string>([id]);
  const fila = [id];
  while (fila.length > 0) {
    const atual = fila.shift();
    const w = paredes.find((v) => v.id === atual);
    if (!w) continue;
    for (const v of vizinhas(w)) {
      if (achadas.has(v.id)) continue;
      achadas.add(v.id);
      fila.push(v.id);
    }
  }
  return paredes.filter((w) => achadas.has(w.id));
}

const nosCantos = (paredes: readonly Parede[], w: Parede): Extremo[] => [...extremosEm(paredes, w.a), ...extremosEm(paredes, w.b)];

/** Paredes ligadas entre si pelos cantos: um cômodo fechado, ou um trecho de paredes que dobra. */
export const paredesEmSequencia = (paredes: readonly Parede[], id: string): Parede[] => alcancar(paredes, id, (w) => nosCantos(paredes, w));

/** Todas as paredes da mesma casa: as ligadas entre si por canto ou por apoio. */
export const paredesLigadas = (paredes: readonly Parede[], id: string): Parede[] =>
  alcancar(paredes, id, (w) => [
    ...nosCantos(paredes, w),
    ...extremosApoiados(paredes, w),
    ...paredes.filter((v) => extremosApoiados(paredes, v).some((e) => e.id === w.id)),
  ]);

/** Das paredes escolhidas, as que podem girar sem se soltar de alguma que ficou de fora da escolha. */
export function paredesGiraveis(paredes: readonly Parede[], ids: readonly string[]): Set<string> {
  const escolhidas = paredes.filter((w) => ids.includes(w.id));
  const deFora = (w: Parede) => !ids.includes(w.id);
  const podem = escolhidas.filter((w) => {
    const grupo = paredesLigadas(escolhidas, w.id);
    if (grupo.some((v) => paredesEmSequencia(paredes, v.id).some(deFora))) return false;
    return grupo.some((v) => voltaFechada(paredes, v.id)) || !paredesLigadas(paredes, w.id).some(deFora);
  });
  return new Set(podem.map((w) => w.id));
}

interface Passo {
  id: string;
  /** Canto por onde se chega à parede e canto por onde se sai dela. */
  entrada: Ponto;
  saida: Ponto;
  antes: Passo | null;
}

/**
 * Se a parede fecha uma volta com outras, devolve os cantos na ordem e as paredes da volta. Quando há mais de uma
 * volta possível, como em dois cômodos que dividem uma parede, vale a que tem menos paredes.
 */
export function voltaFechada(paredes: readonly Parede[], id: string): { cantos: Ponto[]; ids: string[] } | null {
  const inicio = paredes.find((w) => w.id === id);
  if (!inicio) return null;
  const fila: Passo[] = [{ id, entrada: inicio.a, saida: inicio.b, antes: null }];
  const vistas = new Set([id]);
  for (const passo of fila) {
    for (const w of paredes) {
      const pelaA = mesmoPonto(w.a, passo.saida);
      if (vistas.has(w.id) || (!pelaA && !mesmoPonto(w.b, passo.saida))) continue;
      const saida = pelaA ? w.b : w.a;
      const chegou = mesmoPonto(saida, inicio.a);
      // Duas paredes uma em cima da outra não fecham cômodo.
      if (chegou && !passo.antes) continue;
      vistas.add(w.id);
      const proximo: Passo = { id: w.id, entrada: passo.saida, saida, antes: passo };
      fila.push(proximo);
      if (!chegou) continue;
      const volta: Passo[] = [];
      for (let p: Passo | null = proximo; p; p = p.antes) volta.unshift(p);
      return { cantos: volta.map((p) => p.entrada), ids: volta.map((p) => p.id) };
    }
  }
  return null;
}

/**
 * Quando a última parede fecha o cômodo, vira a espessura para o lado de fora. A parede dividida com um cômodo
 * que já estava fechado fica como está.
 */
export function espessuraParaFora(paredes: readonly Parede[], id: string): Parede[] {
  const volta = voltaFechada(paredes, id);
  if (!volta) return [...paredes];
  const antes = paredes.filter((w) => w.id !== id);
  const horario = areaComSinal(volta.cantos) > 0;
  return paredes.map((w) => {
    const i = volta.ids.indexOf(w.id);
    if (i < 0 || voltaFechada(antes, w.id)) return w;
    const segueAVolta = mesmoPonto(w.a, volta.cantos[i]!);
    return { ...w, lado: segueAVolta === horario ? 1 : -1 };
  });
}

/** Onde o ponto está em relação à parede: ao longo dela (0 a 1) e atravessando a espessura, em metros. */
function naParede(w: Parede, p: Ponto): { t: number; altura: number; encostado: boolean } {
  const { t } = projetar(p, w.a, w.b);
  const altura = escalar(sub(p, w.a), paraFora(w));
  return { t, altura, encostado: t > -1e-6 && t < 1 + 1e-6 && altura > -0.002 && altura < w.espessura + 0.002 };
}

/**
 * Pontas de uma parede desenhada de um cômodo fechado para fora dele: vão para a face de fora. Se ficassem no canto
 * de dentro, a medida digitada incluiria a espessura da parede em comum, que a trena não mede.
 */
export function pontasPorFora(paredes: readonly Parede[], a: Ponto, b: Ponto): [Ponto, Ponto] {
  const sair = (ponta: Ponto, outra: Ponto): number => {
    const d = direcao(ponta, outra);
    const recuos = paredes.flatMap((w) => {
      const rumo = escalar(d, paraFora(w));
      const { altura, encostado } = naParede(w, ponta);
      return rumo > 0.3 && encostado && voltaFechada(paredes, w.id) ? [(w.espessura - altura) / rumo] : [];
    });
    return Math.max(0, ...recuos);
  };
  const [ra, rb] = [sair(a, b), sair(b, a)];
  // Curta demais para atravessar a parede: fica como foi desenhada.
  if (ra + rb > distancia(a, b) - 0.01) return [a, b];
  return [soma(a, vezes(direcao(a, b), ra)), soma(b, vezes(direcao(b, a), rb))];
}

/**
 * Quem desenha um cômodo encostado em outro termina na mesma parede em que começou: o quarto lado já existe.
 * Devolve esse lado, desenhado sobre a parede que está lá, como nos cômodos prontos. Assim o cômodo novo fica
 * fechado e tem as próprias medidas.
 */
export function ladoEmComum(paredes: readonly Parede[], id: string): Pick<Parede, 'a' | 'b' | 'espessura' | 'lado'> | null {
  const trecho = paredesEmSequencia(paredes, id);
  const pontas = trecho.flatMap((w) => [w.a, w.b]);
  const livres = pontas.filter((p) => pontas.filter((q) => mesmoPonto(p, q)).length === 1);
  if (trecho.length < 2 || livres.length !== 2) return null;
  const [b, a] = livres as [Ponto, Ponto];
  for (const w of paredes) {
    const [pa, pb] = [naParede(w, a), naParede(w, b)];
    if (trecho.includes(w) || !pa.encostado || !pb.encostado) continue;
    const face = [0, w.espessura].find((h) => Math.abs(pa.altura - h) < 0.002 && Math.abs(pb.altura - h) < 0.002);
    if (face === undefined) continue;
    const paraDentroDela = vezes(paraFora(w), face === 0 ? 1 : -1);
    return { a, b, espessura: w.espessura, lado: escalar(esquerda(direcao(a, b)), paraDentroDela) > 0 ? 1 : -1 };
  }
  return null;
}

/** Ponto da face interna a uma distância do ponto a. */
export const pontoNaParede = (w: Parede, metros: number): Ponto => soma(w.a, vezes(sentido(w), metros));

/** Mantém a abertura inteira dentro da parede. */
export function prenderNaParede(w: Parede, posicao: number, largura: number): number {
  const total = comprimento(w);
  if (largura >= total) return total / 2;
  return Math.min(Math.max(posicao, largura / 2), total - largura / 2);
}

/** Depois que as paredes mudam, deixa portas e janelas no mesmo lugar do cômodo. */
export function acompanharAberturas(aberturas: readonly Abertura[], antes: readonly Parede[], depois: readonly Parede[]): Abertura[] {
  return aberturas.map((o) => {
    const de = antes.find((w) => w.id === o.parede);
    const para = depois.find((w) => w.id === o.parede);
    if (!de || !para || de === para) return o;
    const andouInteira = distancia(sub(para.a, de.a), sub(para.b, de.b)) < 1e-6;
    const posicao = andouInteira ? o.posicao : projetar(pontoNaParede(de, o.posicao), para.a, para.b).t * comprimento(para);
    return { ...o, posicao: prenderNaParede(para, posicao, o.largura) };
  });
}
