// Geometria das vias. Uma via é descrita por poucas medidas (largura, raio, ângulo) e o contorno sai delas: mudar a
// largura digitada refaz esquinas, calçadas e faixas. Tudo em metros.
import { z } from 'zod';
import { caixaDosPontos, cantosGirados, dentroDoPoligono, distancia, girar, grausDe, meio, type Ponto, projetar, soma, sub, vezes } from './geometria.ts';
import { DIVISORIAS, type Medida, type MedidaDaVia, MEDIDAS_DE_VIA, PAVIMENTOS, type Via } from './tipos.ts';

export type EstiloDaFaixa = 'divisoria' | 'faixa' | 'bordo';
export interface FaixaPintada {
  pontos: Ponto[];
  /** Divisória separa sentidos opostos (amarela); faixa separa o mesmo sentido; bordo limita o acostamento. */
  estilo: EstiloDaFaixa;
  tracejada: boolean;
}

export interface DesenhoDaVia {
  /** Pista com calçada ou acostamento. Sem eles, é igual à pista. */
  contorno: Ponto[];
  pista: Ponto[];
  /** Canteiro e ilha, por cima da pista. */
  ilhas: Ponto[][];
  /** Meio-fio, ou a borda da pista. É nele que as medidas se prendem. */
  bordas: Ponto[][];
  /** Limite da calçada ou do acostamento. */
  limites: Ponto[][];
  faixas: FaixaPintada[];
  /** Meio de cada pista, com a largura dela: orienta a sinalização. */
  eixos: { pontos: Ponto[]; largura: number }[];
  /** Cantos e centros em que o encaixe gruda. */
  nos: { chave: string; ponto: Ponto }[];
}

const RAD = Math.PI / 180;
const versor = (graus: number): Ponto => ({ x: Math.cos(graus * RAD), y: Math.sin(graus * RAD) });
/** De quantos em quantos graus uma curva vira segmentos. */
const PASSO_DO_ARCO = 4;

function arco(centro: Ponto, raio: number, de: number, ate: number): Ponto[] {
  const n = Math.max(1, Math.ceil(Math.abs(ate - de) / PASSO_DO_ARCO));
  return Array.from({ length: n + 1 }, (_, i) => soma(centro, vezes(versor(de + ((ate - de) * i) / n), raio)));
}

/** Largura total da pista: as duas pistas e o canteiro, quando há. */
export const larguraDaPista = (v: Via): number => (v.canteiro > 0 ? 2 * v.largura + v.canteiro : v.largura);
const margemDe = (v: Via): number => (v.beira === 'nenhuma' ? 0 : v.margem);
export const podeTerCanteiro = (v: Pick<Via, 'forma'>): boolean => v.forma === 'reta' || v.forma === 'curva';

// ---------------------------------------------------------------- reta e curva

/** Linha paralela ao eixo, a `d` metros dele. Positivo é o lado de baixo, para onde a curva vira. */
function paralela(v: Via, d: number): Ponto[] {
  const [antes, depois] = [v.bracos[0]!, v.bracos[1]!];
  if (v.forma === 'reta') return [{ x: -antes, y: d }, { x: depois, y: d }];
  const meioAngulo = v.angulo / 2;
  const raio = Math.max(0.05, v.raio - d);
  const pontos = arco({ x: 0, y: v.raio }, raio, -90 - meioAngulo, -90 + meioAngulo);
  return [soma(pontos[0]!, vezes(versor(-meioAngulo), -antes)), ...pontos, soma(pontos.at(-1)!, vezes(versor(meioAngulo), depois))];
}

const entre = (a: Ponto[], b: Ponto[]): Ponto[] => [...a, ...[...b].reverse()];

function desenharTrecho(v: Via): DesenhoDaVia {
  const meia = larguraDaPista(v) / 2;
  const fora = meia + margemDe(v);
  const bordas = [paralela(v, -meia), paralela(v, meia)];
  const ilhas: Ponto[][] = [];
  if (v.canteiro > 0) {
    const c = [paralela(v, -v.canteiro / 2), paralela(v, v.canteiro / 2)];
    ilhas.push(entre(c[0]!, c[1]!));
    bordas.push(...c);
  }
  const faixas: FaixaPintada[] = [];
  const centros = v.canteiro > 0 ? [-(v.canteiro + v.largura) / 2, (v.canteiro + v.largura) / 2] : [0];
  for (const centro of centros) faixas.push(...separadores(v, v.canteiro > 0).flatMap((s) => pintar(s, (d) => paralela(v, centro + d))));
  if (v.beira === 'acostamento') faixas.push(...bordas.slice(0, 2).map((pontos): FaixaPintada => ({ pontos, estilo: 'bordo', tracejada: false })));
  return {
    contorno: entre(paralela(v, -fora), paralela(v, fora)),
    pista: entre(bordas[0]!, bordas[1]!),
    ilhas,
    bordas,
    limites: fora > meia ? [paralela(v, -fora), paralela(v, fora)] : [],
    faixas,
    eixos: centros.map((d) => ({ pontos: paralela(v, d), largura: v.largura })),
    nos: bordas.flatMap((b, i) => [{ chave: `b${i}i`, ponto: b[0]! }, { chave: `b${i}f`, ponto: b.at(-1)! }]),
  };
}

interface Separador {
  d: number;
  estilo: EstiloDaFaixa;
  tipo: Via['divisoria'];
}

/** Linhas entre as faixas de uma pista, medidas a partir do meio dela. */
function separadores(v: Via, maoUnica = false, largura = v.largura): Separador[] {
  const lista: Separador[] = [];
  const umSentido = v.maoUnica || maoUnica;
  const meioDaPista = Math.floor(v.faixas / 2);
  for (let i = 1; i < v.faixas; i++) {
    const divide = !umSentido && i === meioDaPista;
    if (divide && v.divisoria === 'nenhuma') continue;
    lista.push({ d: -largura / 2 + (i * largura) / v.faixas, estilo: divide ? 'divisoria' : 'faixa', tipo: divide ? v.divisoria : 'tracejada' });
  }
  return lista;
}

/** Distância entre as duas linhas da faixa dupla, em metros. */
const VAO_DA_DUPLA = 0.3;

function pintar(s: Separador, linha: (d: number) => Ponto[]): FaixaPintada[] {
  const uma = (d: number, tracejada: boolean): FaixaPintada => ({ pontos: linha(d), estilo: s.estilo, tracejada });
  const duas = (cima: boolean, baixo: boolean) => [uma(s.d - VAO_DA_DUPLA / 2, cima), uma(s.d + VAO_DA_DUPLA / 2, baixo)];
  switch (s.tipo) {
    case 'dupla':
      return duas(false, false);
    case 'continua-tracejada':
      return duas(false, true);
    case 'tracejada-continua':
      return duas(true, false);
    default:
      return [uma(s.d, s.tipo === 'tracejada')];
  }
}

// ---------------------------------------------------------------- cruzamento, T e rotatória

export interface Braco {
  /** Direção em graus, no sentido dos ponteiros do relógio, a partir da direita. */
  angulo: number;
  meia: number;
  comprimento: number;
  indice: number;
}

/** Braços na ordem em que aparecem girando no sentido do relógio. */
export function bracosDaVia(v: Via): Braco[] {
  const angulos = {
    reta: [180, 0],
    curva: [180, 0],
    cruzamento: [180, 0, v.angulo + 180, v.angulo],
    t: [180, 0, v.angulo],
    rotatoria: [[], [180], [180, 0], [180, 0, 90], [180, 0, 270, 90]][v.bracos.length]!,
  }[v.forma];
  return angulos
    .map((angulo, indice) => ({
      angulo: angulo % 360,
      meia: (indice > 1 && v.forma !== 'rotatoria' ? v.transversal : larguraDaPista(v)) / 2,
      comprimento: v.bracos[indice] ?? v.bracos[0]!,
      indice,
    }))
    .sort((a, b) => a.angulo - b.angulo);
}

interface Esquina {
  /** Contorno de um braço até o seguinte, sem as pontas. */
  pontos: Ponto[];
  /** Onde a esquina começa em cada um dos dois braços, a partir do centro. */
  recuos: [number, number];
}

function esquinaEntre(a: Braco, b: Braco, extra: number, raio: number, circulo: number | null): Esquina {
  const abertura = (((b.angulo - a.angulo) % 360) + 360) % 360 || 360;
  const [ma, mb] = [a.meia + extra, b.meia + extra];
  const [ua, ub] = [versor(a.angulo), versor(b.angulo)];
  const na = versor(a.angulo + 90);
  if (circulo !== null) {
    // O meio-fio do braço encosta no da pista circular por um arco tangente aos dois.
    const lado = (meia: number) => {
      const r = Math.max(circulo + raio, meia + raio + 0.01);
      const ao = Math.sqrt(r * r - (meia + raio) ** 2);
      return { ao, desvio: Math.atan2(meia + raio, ao) / RAD, centro: { ao, lado: meia + raio } };
    };
    const [la, lb] = [lado(ma), lado(mb)];
    const nb = versor(b.angulo - 90);
    const ca = soma(vezes(ua, la.centro.ao), vezes(na, la.centro.lado));
    const cb = soma(vezes(ub, lb.centro.ao), vezes(nb, lb.centro.lado));
    const [ia, ib] = [a.angulo + la.desvio, a.angulo + abertura - lb.desvio];
    // Vias largas ocupam a volta toda: não sobra pista circular entre as duas, só a esquina.
    if (ib <= ia) return esquinaEntre(a, b, extra, raio, null);
    return {
      pontos: [
        ...(raio > 0.01 ? arco(ca, raio, a.angulo - 90, a.angulo - 180 + la.desvio) : []),
        ...arco({ x: 0, y: 0 }, circulo, ia, ib),
        ...(raio > 0.01 ? arco(cb, raio, a.angulo + abertura + 180 - lb.desvio, a.angulo + abertura + 90) : []),
      ],
      recuos: [la.ao, lb.ao],
    };
  }
  const seno = Math.sin(abertura * RAD);
  // Braços em linha reta: o meio-fio segue direto de um para o outro.
  if (Math.abs(seno) < 1e-6) return { pontos: [], recuos: [0, 0] };
  const cosseno = Math.cos(abertura * RAD);
  const [sa, sb] = [(mb + ma * cosseno) / seno, (ma + mb * cosseno) / seno];
  const quina = soma(vezes(ua, sa), vezes(na, ma));
  if (abertura > 180 || raio < 0.01) return { pontos: [quina], recuos: [Math.max(0, sa), Math.max(0, sb)] };
  const tangente = raio / Math.tan((abertura * RAD) / 2);
  const centro = soma(quina, vezes(versor(a.angulo + abertura / 2), raio / Math.sin((abertura * RAD) / 2)));
  return {
    pontos: arco(centro, raio, a.angulo - 90, a.angulo - 90 - (180 - abertura)),
    recuos: [sa + tangente, sb + tangente],
  };
}

/** Metade da pista circular, por fora. Nunca menor que a via que chega nela. */
export const raioDeFora = (v: Via): number => (v.bracos.length === 0 ? v.ilha / 2 + v.anel : Math.max(v.ilha / 2 + v.anel, larguraDaPista(v) / 2 + 0.1));

/** Rotatória sem nenhuma via ligada: só a ilha e a pista em volta. */
function desenharAnel(v: Via): DesenhoDaVia {
  const volta = (raio: number) => arco({ x: 0, y: 0 }, raio, 0, 360);
  const fora = v.ilha / 2 + v.anel;
  const margem = margemDe(v);
  const bordas = [volta(fora), volta(v.ilha / 2)];
  const limites = margem > 0 ? [volta(fora + margem)] : [];
  return {
    contorno: (limites[0] ?? bordas[0]!).slice(0, -1),
    pista: bordas[0]!.slice(0, -1),
    ilhas: [bordas[1]!.slice(0, -1)],
    bordas,
    limites,
    faixas: v.beira === 'acostamento' ? [{ pontos: bordas[0]!, estilo: 'bordo', tracejada: false }] : [],
    eixos: [{ pontos: volta(v.ilha / 2 + v.anel / 2), largura: v.anel }],
    nos: [{ chave: 'eixo', ponto: { x: 0, y: 0 } }],
  };
}

function desenharEncontro(v: Via): DesenhoDaVia {
  if (v.bracos.length === 0) return desenharAnel(v);
  const bracos = bracosDaVia(v);
  const margem = margemDe(v);
  const circulo = v.forma === 'rotatoria' ? raioDeFora(v) : null;
  const pares = bracos.map((a, i) => [a, bracos[(i + 1) % bracos.length]!] as const);
  const volta = (extra: number) => {
    const raio = Math.max(0, v.esquina - extra);
    return pares.map(([a, b]) => esquinaEntre(a, b, extra, raio, circulo === null ? null : circulo + extra));
  };
  const esquinas = volta(0);
  const calcadas = volta(margem);
  const recuoEm = (lista: Esquina[], i: number) => Math.max(lista[i]!.recuos[0], lista[(i + bracos.length - 1) % bracos.length]!.recuos[1]);
  const recuo = bracos.map((_, i) => recuoEm(esquinas, i));
  // O braço nunca é mais curto que a esquina. Os dois lados dele terminam na mesma altura.
  const alcance = bracos.map((b, i) => Math.max(b.comprimento, recuo[i]! + 0.5, recuoEm(calcadas, i) + 0.5));
  const linhas = (extra: number, lista: Esquina[]) =>
    pares.map(([a, b], i) => {
      const j = (i + 1) % bracos.length;
      const inicio = soma(vezes(versor(a.angulo), alcance[i]!), vezes(versor(a.angulo + 90), a.meia + extra));
      const fim = soma(vezes(versor(b.angulo), alcance[j]!), vezes(versor(b.angulo - 90), b.meia + extra));
      return [inicio, ...lista[i]!.pontos, fim];
    });
  const bordas = linhas(0, esquinas);
  const limites = margem > 0 ? linhas(margem, calcadas) : [];
  const faixas: FaixaPintada[] = bracos.flatMap((b, i) =>
    separadores(v, false, 2 * b.meia).flatMap((s) =>
      pintar(s, (d) => {
        const lado = vezes(versor(b.angulo + 90), d);
        return [soma(vezes(versor(b.angulo), alcance[i]!), lado), soma(vezes(versor(b.angulo), recuo[i]!), lado)];
      }),
    ),
  );
  const ilhas: Ponto[][] = [];
  if (v.forma === 'rotatoria') {
    const ilha = arco({ x: 0, y: 0 }, v.ilha / 2, 0, 360);
    ilhas.push(ilha.slice(0, -1));
    bordas.push(ilha);
  }
  if (v.beira === 'acostamento') faixas.push(...bordas.slice(0, pares.length).map((pontos): FaixaPintada => ({ pontos, estilo: 'bordo', tracejada: false })));
  return {
    contorno: (limites.length > 0 ? limites : bordas.slice(0, pares.length)).flat(),
    pista: bordas.slice(0, pares.length).flat(),
    ilhas,
    bordas,
    limites,
    faixas,
    eixos: bracos.map((b, i) => ({ pontos: [vezes(versor(b.angulo), alcance[i]!), vezes(versor(b.angulo), recuo[i]!)], largura: 2 * b.meia })),
    nos: [
      ...bordas.slice(0, pares.length).flatMap((b, i) => {
        const pontas = [{ chave: `b${i}i`, ponto: b[0]! }, { chave: `b${i}f`, ponto: b.at(-1)! }];
        // Onde a esquina começa e termina de arredondar.
        return b.length > 3 ? [...pontas, { chave: `b${i}e`, ponto: b[1]! }, { chave: `b${i}s`, ponto: b.at(-2)! }] : b.length === 3 ? [...pontas, { chave: `b${i}e`, ponto: b[1]! }] : pontas;
      }),
      { chave: 'eixo', ponto: { x: 0, y: 0 } },
    ],
  };
}

// ---------------------------------------------------------------- no lugar certo

/** Do desenho da via (centro em 0,0 e sem giro) para o local. */
export const daVia = (v: Via, p: Ponto): Ponto => soma(girar(p, v.giro), v);
export const paraVia = (v: Via, p: Ponto): Ponto => girar(sub(p, v), -v.giro);

const prontos = new WeakMap<Via, DesenhoDaVia>();

export function desenhoDaVia(v: Via): DesenhoDaVia {
  let d = prontos.get(v);
  if (!d) {
    const s = podeTerCanteiro(v) ? desenharTrecho(v) : desenharEncontro(v);
    const no = (p: Ponto) => daVia(v, p);
    d = {
      contorno: s.contorno.map(no),
      pista: s.pista.map(no),
      ilhas: s.ilhas.map((i) => i.map(no)),
      bordas: s.bordas.map((b) => b.map(no)),
      limites: s.limites.map((b) => b.map(no)),
      faixas: s.faixas.map((f) => ({ ...f, pontos: f.pontos.map(no) })),
      eixos: s.eixos.map((e) => ({ ...e, pontos: e.pontos.map(no) })),
      nos: s.nos.map((n) => ({ ...n, ponto: no(n.ponto) })),
    };
    prontos.set(v, d);
  }
  return d;
}

/** Ponta de cada braço, no eixo: é por ela que se estica ou encurta o desenho. */
export function pontasDosBracos(v: Via): { indice: number; ponto: Ponto; direcao: Ponto }[] {
  if (podeTerCanteiro(v)) {
    const eixo = paralela(v, 0);
    return [
      { indice: 0, de: eixo[1]!, ponto: eixo[0]! },
      { indice: 1, de: eixo.at(-2)!, ponto: eixo.at(-1)! },
    ].map(({ indice, de, ponto }) => ({ indice, ponto: daVia(v, ponto), direcao: vezes(sub(daVia(v, ponto), daVia(v, de)), 1 / distancia(ponto, de)) }));
  }
  return bracosDaVia(v).map((b) => ({ indice: b.indice, ponto: daVia(v, vezes(versor(b.angulo), b.comprimento)), direcao: versor(b.angulo + v.giro) }));
}

/** Comprimento de um braço que a rotatória ganha, contado do centro. */
const sobraDoBraco = (v: Via): number => Math.ceil(raioDeFora(v) + v.esquina + Math.max(6, v.largura));

/** Quantas vias chegam na rotatória. As que já existiam ficam como estavam. */
export function comSaidas(v: Via, saidas: number): Via {
  const bracos = Array.from({ length: saidas }, (_, i) => v.bracos[i] ?? v.bracos[0] ?? sobraDoBraco(v));
  const { largura, ...outras } = v.medidas;
  return { ...v, bracos, medidas: saidas === 0 ? outras : { ...outras, ...(largura ? { largura } : {}) } };
}

/** Limites do ângulo em cada forma: no cruzamento, ângulo raso demais juntaria as duas vias numa só. */
export const limitesDoAngulo = (v: Pick<Via, 'forma'>): readonly [number, number] => (v.forma === 'curva' ? [10, 180] : [15, 165]);

const MENOR_BRACO = 0.5;

/** Leva a ponta de um braço até perto do ponto, sem mudar o resto. */
export function esticarBraco(v: Via, indice: number, para: Ponto): Via {
  const ponta = pontasDosBracos(v).find((p) => p.indice === indice);
  if (!ponta) return v;
  const quanto = sub(para, ponta.ponto).x * ponta.direcao.x + sub(para, ponta.ponto).y * ponta.direcao.y;
  const novo = Math.max(MENOR_BRACO, Math.round((v.bracos[indice]! + quanto) * 10) / 10);
  return { ...v, bracos: v.bracos.map((b, i) => (i === indice ? novo : b)) };
}

// ---------------------------------------------------------------- pontos do meio-fio

/** Ponto da linha mais perto de p, e onde ele cai: 0 no começo da linha, 1 no fim. */
export function maisPertoNaLinha(linha: readonly Ponto[], p: Ponto): { ponto: Ponto; t: number; distancia: number } {
  let andado = 0;
  let melhor = { ponto: linha[0]!, ao: 0, distancia: Infinity };
  for (let i = 1; i < linha.length; i++) {
    const [a, b] = [linha[i - 1]!, linha[i]!];
    const trecho = distancia(a, b);
    const t = Math.min(1, Math.max(0, projetar(p, a, b).t));
    const ponto = soma(a, vezes(sub(b, a), t));
    const d = distancia(p, ponto);
    if (d < melhor.distancia) melhor = { ponto, ao: andado + trecho * t, distancia: d };
    andado += trecho;
  }
  return { ponto: melhor.ponto, t: andado > 0 ? melhor.ao / andado : 0, distancia: melhor.distancia };
}

export function pontoNaLinha(linha: readonly Ponto[], t: number): Ponto {
  const trechos = linha.slice(1).map((b, i) => distancia(linha[i]!, b));
  let falta = t * trechos.reduce((a, b) => a + b, 0);
  for (const [i, trecho] of trechos.entries()) {
    if (falta <= trecho || i === trechos.length - 1) return soma(linha[i]!, vezes(sub(linha[i + 1]!, linha[i]!), trecho > 0 ? Math.min(1, falta / trecho) : 0));
    falta -= trecho;
  }
  return linha[0]!;
}

/** Como o símbolo entra na via: no sentido dela, atravessado, ou com a largura da pista. */
export type NaVia = 'ao-longo' | 'atravessado' | 'de-borda-a-borda';

export const naPista = (v: Via, p: Ponto): boolean => dentroDoPoligono(p, desenhoDaVia(v).pista);

/** Meio da pista mais perto do ponto, a largura dela e o giro que põe um símbolo desenhado em pé ao longo da via. */
export function eixoPerto(vias: readonly Via[], p: Ponto): { ponto: Ponto; largura: number; giro: number } | null {
  let melhor: { ponto: Ponto; largura: number; giro: number; distancia: number } | null = null;
  for (const v of vias) {
    if (!naPista(v, p)) continue;
    for (const { pontos, largura } of desenhoDaVia(v).eixos) {
      for (let i = 1; i < pontos.length; i++) {
        const [a, b] = [pontos[i - 1]!, pontos[i]!];
        const { ponto, distancia: d } = maisPertoNaLinha([a, b], p);
        if (melhor && d >= melhor.distancia) continue;
        const giro = Math.round((((grausDe(sub(b, a)) + 90) % 180) + 180) % 180) % 180;
        melhor = { ponto, largura, giro, distancia: d };
      }
    }
  }
  return melhor && { ponto: melhor.ponto, largura: melhor.largura, giro: melhor.giro };
}

/** O símbolo fica inteiro na pista, sem passar do meio-fio nem cobrir canteiro ou ilha? */
export function cabeNaPista(vias: readonly Via[], centro: Ponto, largura: number, altura: number, giro: number): boolean {
  // Encostar no meio-fio não é passar dele: a faixa de pedestres vai de borda a borda.
  const cantos = cantosGirados(centro, largura * 0.99, altura * 0.99, giro);
  const partes = 8;
  const contorno = cantos.flatMap((a, i) => {
    const b = cantos[(i + 1) % 4]!;
    return Array.from({ length: partes }, (_, k) => soma(a, vezes(sub(b, a), k / partes)));
  });
  const livre = (v: Via, p: Ponto) => naPista(v, p) && !desenhoDaVia(v).ilhas.some((ilha) => dentroDoPoligono(p, ilha));
  return [centro, ...contorno].every((p) => vias.some((v) => livre(v, p)));
}

/** O que sobra entre o símbolo e o meio-fio, quando há espaço. */
const FOLGA_NA_PISTA = 0.3;

/**
 * Dos lugares dados, os que deixam o símbolo inteiro na pista: primeiro os que sobram do meio-fio, depois os justos. Se
 * a pista for menor que o símbolo, ele fica no meio dela. Vazio quando nenhum lugar é de via.
 */
export function lugaresNaPista(vias: readonly Via[], lugares: readonly Ponto[], o: { largura: number; altura: number; naVia: NaVia }): Ponto[] {
  const postos = lugares.flatMap((q) => {
    const eixo = eixoPerto(vias, q);
    if (!eixo) return [];
    const inteiro = o.naVia === 'de-borda-a-borda';
    return [{ p: inteiro ? eixo.ponto : q, meio: eixo.ponto, giro: eixo.giro, largura: inteiro ? eixo.largura : o.largura }];
  });
  const justos = postos.filter((l) => cabeNaPista(vias, l.p, l.largura, o.altura, l.giro));
  if (justos.length === 0) return postos.map((l) => l.meio);
  const comFolga = justos.filter((l) => cabeNaPista(vias, l.p, l.largura + 2 * FOLGA_NA_PISTA, o.altura, l.giro));
  return [...comFolga, ...justos].map((l) => l.p);
}

// ---------------------------------------------------------------- medidas

export interface LugarDaMedida {
  campo: MedidaDaVia;
  /** Pontos medidos, no local. */
  a: Ponto;
  b: Ponto;
  /** Para onde a linha de cota se afasta. Null quando ela fica em cima da via. */
  fora: Ponto | null;
}

export const NOME_DA_MEDIDA: Record<MedidaDaVia, string> = {
  largura: 'Largura da pista',
  transversal: 'Largura da transversal',
  canteiro: 'Largura do canteiro',
  raio: 'Raio da curva',
  ilha: 'Diâmetro da ilha',
  anel: 'Largura do anel',
  margem: 'Largura da calçada',
};

export function nomeDaMedida(v: Pick<Via, 'canteiro' | 'beira'>, campo: MedidaDaVia): string {
  if (campo === 'largura' && v.canteiro > 0) return 'Largura de cada pista';
  if (campo === 'margem' && v.beira === 'acostamento') return 'Largura do acostamento';
  return NOME_DA_MEDIDA[campo];
}

/** Medidas que definem o desenho desta via. Todas precisam ser digitadas para o croqui ter escala. */
export function medidasQueDefinem(v: Pick<Via, 'forma' | 'canteiro' | 'beira' | 'bracos'>): MedidaDaVia[] {
  return MEDIDAS_DE_VIA.filter((campo) => {
    switch (campo) {
      case 'largura':
        return v.bracos.length > 0;
      case 'transversal':
        return v.forma === 'cruzamento' || v.forma === 't';
      case 'canteiro':
        return podeTerCanteiro(v) && v.canteiro > 0;
      case 'raio':
        return v.forma === 'curva';
      case 'ilha':
      case 'anel':
        return v.forma === 'rotatoria';
      case 'margem':
        return v.beira !== 'nenhuma';
    }
  });
}

export function lugaresDasMedidas(v: Via): LugarDaMedida[] {
  const trecho = podeTerCanteiro(v);
  const pontas = pontasDosBracos(v);
  const naPonta = (indice: number) => {
    // Rotatória sem braço, ou com um só: a medida da calçada sai do lado direito da volta.
    if (!pontas.some((p) => p.indice === indice)) {
      const u = versor(v.giro);
      return { fora: { x: -u.y, y: u.x }, em: (d: number) => soma(v, vezes(u, raioDeFora(v) - larguraDaPista(v) / 2 + d)) };
    }
    const { ponto, direcao } = pontas.find((p) => p.indice === indice)!;
    const comprimento = trecho ? 0 : Math.max(0, alcanceDoBraco(v, indice) - v.bracos[indice]!);
    const lado = { x: -direcao.y, y: direcao.x };
    return { fora: direcao, em: (d: number) => soma(soma(ponto, vezes(direcao, comprimento)), vezes(lado, d)) };
  };
  const [inicio, fim] = [naPonta(0), naPonta(1)];
  const meia = larguraDaPista(v) / 2;
  return medidasQueDefinem(v).map((campo): LugarDaMedida => {
    switch (campo) {
      case 'largura':
        return { campo, a: inicio.em(meia), b: inicio.em(meia - v.largura), fora: inicio.fora };
      case 'transversal': {
        const p = naPonta(2);
        return { campo, a: p.em(-v.transversal / 2), b: p.em(v.transversal / 2), fora: p.fora };
      }
      case 'canteiro':
        return { campo, a: fim.em(-v.canteiro / 2), b: fim.em(v.canteiro / 2), fora: fim.fora };
      case 'margem':
        return { campo, a: fim.em(meia), b: fim.em(meia + v.margem), fora: fim.fora };
      case 'raio':
        return { campo, a: daVia(v, { x: 0, y: v.raio }), b: daVia(v, { x: 0, y: 0 }), fora: null };
      case 'ilha':
        return { campo, a: daVia(v, { x: -v.ilha / 2, y: 0 }), b: daVia(v, { x: v.ilha / 2, y: 0 }), fora: null };
      case 'anel': {
        const u = versor(225);
        return { campo, a: daVia(v, vezes(u, v.ilha / 2)), b: daVia(v, vezes(u, raioDeFora(v))), fora: null };
      }
    }
  });
}

/** Até onde o braço foi desenhado de fato: nunca menos que a esquina. */
function alcanceDoBraco(v: Via, indice: number): number {
  const b = bracosDaVia(v).findIndex((x) => x.indice === indice);
  const borda = desenharEncontro(v).bordas[b]!;
  const u = versor(bracosDaVia(v)[b]!.angulo);
  return borda[0]!.x * u.x + borda[0]!.y * u.y;
}

/** Grava uma medida. A digitada passa a ser o tamanho do desenho. */
export function comMedida(v: Via, campo: MedidaDaVia, medida: Medida): Via {
  return { ...v, ...(medida.tipo === 'calculada' ? {} : { [campo]: medida.valor }), medidas: { ...v.medidas, [campo]: medida } };
}

export const caixaDaVia = (v: Via) => caixaDosPontos(desenhoDaVia(v).contorno);
export const meioDaMedida = (l: LugarDaMedida): Ponto => meio(l.a, l.b);

// ---------------------------------------------------------------- vias prontas

/** Uma via da lista do manifest.json. As medidas são só as do modelo: as reais, quem digita é o Perito. */
export const esquemaViaPronta = z.object({
  id: z.string(),
  nome: z.string(),
  titulo: z.string(),
  forma: z.enum(['reta', 'curva', 'cruzamento', 't', 'rotatoria']),
  bracos: z.array(z.number().positive()).max(4),
  largura: z.number().positive(),
  transversal: z.number().positive().default(7),
  canteiro: z.number().nonnegative().default(0),
  raio: z.number().positive().default(30),
  ilha: z.number().positive().default(10),
  anel: z.number().positive().default(6),
  beira: z.enum(['nenhuma', 'calcada', 'acostamento']).default('nenhuma'),
  margem: z.number().positive().default(2),
  angulo: z.number().min(10).max(180).default(90),
  esquina: z.number().nonnegative().default(4),
  faixas: z.number().int().min(1).max(6).default(2),
  maoUnica: z.boolean().default(false),
  divisoria: z.enum(DIVISORIAS).default('tracejada'),
  pavimento: z.enum(PAVIMENTOS).default('asfalto'),
  /** Categoria de símbolos que abre primeiro. */
  categoria: z.string().optional(),
});
export type ViaPronta = z.infer<typeof esquemaViaPronta>;

export type MedidasDigitadas = Partial<Record<MedidaDaVia, Medida>>;

/**
 * Monta a via do modelo com as medidas digitadas. Quando alguma foi digitada, a calçada ou o acostamento sem medida não
 * é desenhado: seria um tamanho inventado no meio de medidas reais.
 */
export function montarVia(base: ViaPronta, medidas: MedidasDigitadas, id: string, onde: Ponto = { x: 0, y: 0 }): Via {
  const { nome: _n, titulo: _t, categoria: _c, id: _i, ...campos } = base;
  let v: Via = { ...campos, id, tipo: 'via', ...onde, giro: 0, medidas: {}, mostrarMedidas: true, travado: false };
  const digitadas = Object.entries(medidas).filter(([, m]) => m.tipo !== 'calculada') as [MedidaDaVia, Medida][];
  if (digitadas.length > 0 && !medidas.margem) v = { ...v, beira: 'nenhuma' };
  for (const [campo, m] of digitadas) v = comMedida(v, campo, m);
  return v;
}
