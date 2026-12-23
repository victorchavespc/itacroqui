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

/** Pontas de outras paredes encostadas no meio desta (junção em T), em qualquer uma das faces. */
function extremosApoiados(paredes: readonly Parede[], w: Parede): Extremo[] {
  const fora = paraFora(w);
  return paredes.flatMap((v) =>
    v.id === w.id
      ? []
      : (['a', 'b'] as const)
          .filter((l) => {
            const { t } = projetar(v[l], w.a, w.b);
            const altura = escalar(sub(v[l], w.a), fora);
            const naFace = Math.abs(altura) < 0.002 || Math.abs(altura - w.espessura) < 0.002;
            return naFace && t > 1e-6 && t < 1 - 1e-6;
          })
          .map((lado) => ({ id: v.id, lado })),
  );
}

function aplicar(paredes: readonly Parede[], movidos: Set<string>, delta: Ponto): Parede[] {
  return paredes.map((w) => {
    const a = movidos.has(chave(w.id, 'a'));
    const b = movidos.has(chave(w.id, 'b'));
    if (!a && !b) return w;
    return { ...w, a: a ? soma(w.a, delta) : w.a, b: b ? soma(w.b, delta) : w.b };
  });
}

/**
 * Leva junto quem depende das pontas movidas. Parede paralela ao movimento estica; parede atravessada vai
 * inteira, e com ela as pontas que se apoiam no meio dela. `fixos` são pontos que não podem sair do lugar.
 */
function propagar(paredes: readonly Parede[], inicio: Extremo[], delta: Ponto, fixos: Ponto[], editada?: string): Set<string> {
  const movidos = new Set<string>();
  const fila: Extremo[] = [];
  const incluir = (e: Extremo) => {
    const k = chave(e.id, e.lado);
    if (movidos.has(k)) return;
    movidos.add(k);
    fila.push(e);
  };
  inicio.forEach(incluir);
  const d = direcao({ x: 0, y: 0 }, delta);
  while (fila.length > 0) {
    const e = fila.shift()!;
    if (e.id === editada) continue;
    const w = paredes.find((v) => v.id === e.id)!;
    const outro: Lado = e.lado === 'a' ? 'b' : 'a';
    const estica = Math.abs(vetorial(sentido(w), d)) < 0.02;
    if (!estica && !movidos.has(chave(w.id, outro)) && !fixos.some((f) => mesmoPonto(f, w[outro]))) {
      extremosEm(paredes, w[outro]).forEach(incluir);
    }
    if (movidos.has(chave(w.id, 'a')) && movidos.has(chave(w.id, 'b'))) extremosApoiados(paredes, w).forEach(incluir);
  }
  return movidos;
}

/** Muda o comprimento de uma parede. A ponta a fica onde está; a ponta b e o que depende dela andam. */
export function definirComprimento(paredes: readonly Parede[], id: string, novo: number): Parede[] {
  const w = paredes.find((v) => v.id === id);
  if (!w) return [...paredes];
  const delta = vezes(sentido(w), novo - comprimento(w));
  if (Math.hypot(delta.x, delta.y) < 1e-9) return [...paredes];
  const inicio = extremosEm(paredes, w.b).filter((e) => !(e.id === id && e.lado === 'a'));
  const resultado = aplicar(paredes, propagar(paredes, inicio, delta, [w.a], id), delta);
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
 * e as vizinhas esticam ou encolhem.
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
    extremosApoiados(paredes, w).forEach((e) => movidos.add(chave(e.id, e.lado)));
  }
  return conferir(paredes, aplicar(paredes, movidos, d));
}

/** Todas as paredes do mesmo cômodo ou casa: as ligadas entre si por canto ou por apoio. */
export function paredesLigadas(paredes: readonly Parede[], id: string): Parede[] {
  const achadas = new Set<string>([id]);
  const fila = [id];
  while (fila.length > 0) {
    const atual = fila.shift();
    const w = paredes.find((v) => v.id === atual);
    if (!w) continue;
    const vizinhas = [
      ...extremosEm(paredes, w.a),
      ...extremosEm(paredes, w.b),
      ...extremosApoiados(paredes, w),
      ...paredes.filter((v) => extremosApoiados(paredes, v).some((e) => e.id === w.id)).map((v) => ({ id: v.id })),
    ];
    for (const v of vizinhas) {
      if (achadas.has(v.id)) continue;
      achadas.add(v.id);
      fila.push(v.id);
    }
  }
  return paredes.filter((w) => achadas.has(w.id));
}

/** Se a parede fecha uma volta com outras, devolve os cantos na ordem e as paredes da volta. */
export function voltaFechada(paredes: readonly Parede[], id: string): { cantos: Ponto[]; ids: string[] } | null {
  const inicio = paredes.find((w) => w.id === id);
  if (!inicio) return null;
  const cantos = [inicio.a];
  const ids = [id];
  let atual = inicio;
  let ponta = inicio.b;
  while (!mesmoPonto(ponta, inicio.a)) {
    if (ids.length > paredes.length) return null;
    const p = ponta;
    const seguintes = paredes.filter((w) => !ids.includes(w.id) && (mesmoPonto(w.a, p) || mesmoPonto(w.b, p)));
    // Com mais de uma saída, segue a que dobra mais para dentro; basta para cômodos comuns.
    const proxima = seguintes[0];
    if (!proxima || proxima.id === atual.id) return null;
    cantos.push(p);
    ids.push(proxima.id);
    ponta = mesmoPonto(proxima.a, p) ? proxima.b : proxima.a;
    atual = proxima;
  }
  return ids.length >= 3 ? { cantos, ids } : null;
}

/** Quando a última parede fecha o cômodo, vira a espessura de todas para o lado de fora. */
export function espessuraParaFora(paredes: readonly Parede[], id: string): Parede[] {
  const volta = voltaFechada(paredes, id);
  if (!volta) return [...paredes];
  const horario = areaComSinal(volta.cantos) > 0;
  return paredes.map((w) => {
    const i = volta.ids.indexOf(w.id);
    if (i < 0) return w;
    const segueAVolta = mesmoPonto(w.a, volta.cantos[i]!);
    return { ...w, lado: segueAVolta === horario ? 1 : -1 };
  });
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
