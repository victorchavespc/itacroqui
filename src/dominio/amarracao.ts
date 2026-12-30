// Amarração de vestígio: por distâncias a dois pontos fixos (triangulação) ou por x e y a partir de um. Aqui só há
// geometria e texto; quem decide se o marcador pode ser posto no lugar é acompanhar.ts, que olha a escala.
import { direcao, distancia, girar, grausDe, type Ponto, soma, sub, vezes } from './geometria.ts';
import { escreverMedida } from './numeros.ts';
import { sentido } from './paredes.ts';
import { type Amarracao, type Croqui, doTipo, type Elemento, type MedidaDaAmarracao, type Referencia, type Vestigio } from './tipos.ts';

/** Diferença entre as distâncias que ainda é erro de trena, e não medida impossível. */
const FOLGA = 0.02;

export type Impossivel = { porque: 'curtas'; falta: number } | { porque: 'longa'; sobra: number; qual: 0 | 1 } | { porque: 'mesmo-ponto' };

/**
 * Lugares que ficam a `da` de A e a `db` de B: dois, um de cada lado da linha AB, ou um só quando ele cai em cima da
 * linha. O primeiro é o da esquerda de quem vai de A para B.
 */
export function porDistancias(a: Ponto, b: Ponto, da: number, db: number): Ponto[] | Impossivel {
  const ab = distancia(a, b);
  if (ab < 1e-6) return { porque: 'mesmo-ponto' };
  const folga = Math.max(da, db, ab) * FOLGA;
  const u = direcao(a, b);
  if (da + db < ab) {
    if (ab - da - db > folga) return { porque: 'curtas', falta: ab - da - db };
    return [soma(a, vezes(u, da + db > 0 ? (ab * da) / (da + db) : ab / 2))];
  }
  if (Math.abs(da - db) > ab) {
    const sobra = Math.abs(da - db) - ab;
    if (sobra > folga) return { porque: 'longa', sobra, qual: da > db ? 0 : 1 };
    // Quase em linha com os dois pontos, por fora: divide o erro entre as duas medidas.
    return [da > db ? soma(a, vezes(u, (da + ab + db) / 2)) : soma(a, vezes(u, -(da + db - ab) / 2))];
  }
  const ao = (da * da - db * db + ab * ab) / (2 * ab);
  const lado = Math.sqrt(Math.max(0, da * da - ao * ao));
  const pe = soma(a, vezes(u, ao));
  if (lado < 1e-6) return [pe];
  const n = { x: u.y, y: -u.x };
  return [soma(pe, vezes(n, lado)), soma(pe, vezes(n, -lado))];
}

/** Lugares a `x` ao longo da linha de referência e `y` para o lado dela. Quatro, ou menos quando um deles é zero. */
export function porCoordenadas(origem: Ponto, giro: number, x: number, y: number): Ponto[] {
  const sinais = (v: number) => (v > 0 ? [1, -1] : [1]);
  return sinais(y).flatMap((sy) => sinais(x).map((sx) => soma(origem, girar({ x: x * sx, y: y * sy }, giro))));
}

export const acharReferencia = (elementos: readonly Elemento[], id: string | undefined): Referencia | undefined =>
  elementos.find((e): e is Referencia => e.id === id && e.tipo === 'referencia');

/** Direção em que o x é medido: ao longo da parede ou da via em que o ponto fixo está; senão, a horizontal da folha. */
export function eixoDaReferencia(elementos: readonly Elemento[], r: Referencia): { giro: number; ao: 'parede' | 'via' | 'folha' } {
  const e = elementos.find((x) => x.id === r.ancora?.id);
  if (e?.tipo === 'parede') return { giro: grausDe(sentido(e)), ao: 'parede' };
  if (e?.tipo === 'via' && e.forma !== 'curva' && e.forma !== 'rotatoria') return { giro: e.giro, ao: 'via' };
  return { giro: 0, ao: 'folha' };
}

/** Do centro do vestígio até o ponto dele que foi medido. */
export function desvioDoPonto(v: Pick<Vestigio, 'largura' | 'altura' | 'giro'>, ponto: Amarracao['ponto']): Ponto {
  const [l, h] = [v.largura / 2, v.altura / 2];
  const [x, y] = { c: [0, 0], no: [-l, -h], ne: [l, -h], se: [l, h], so: [-l, h], n: [0, -h], s: [0, h] }[ponto] as [number, number];
  return girar({ x, y }, v.giro);
}

export const pontoMedido = (v: Vestigio): Ponto => soma(v, desvioDoPonto(v, v.amarracao?.ponto ?? 'c'));

/** Lugares possíveis do ponto medido, ou por que não há nenhum. Null quando falta ponto fixo. */
export function lugaresPossiveis(elementos: readonly Elemento[], am: Pick<Amarracao, 'tipo' | 'refs' | 'medidas'>): Ponto[] | Impossivel | null {
  const [a, b] = am.refs.map((id) => acharReferencia(elementos, id));
  const [m1, m2] = am.medidas;
  if (!a) return null;
  if (am.tipo === 'coordenadas') return porCoordenadas(a, eixoDaReferencia(elementos, a).giro, m1.valor, m2.valor);
  return b ? porDistancias(a, b, m1.valor, m2.valor) : null;
}

/** O lugar escolhido pelo Perito. Quando só há um possível, é ele. */
export function lugarEscolhido(elementos: readonly Elemento[], am: Amarracao): Ponto | null {
  const lugares = lugaresPossiveis(elementos, am);
  if (!Array.isArray(lugares)) return null;
  return lugares.length === 1 ? lugares[0]! : am.posicao === null ? null : (lugares[am.posicao] ?? null);
}

/** As duas medidas, com os pontos que cada uma liga no desenho. */
export function ligacoes(elementos: readonly Elemento[], v: Vestigio): { de: Ponto; ate: Ponto; medida: MedidaDaAmarracao }[] {
  const am = v.amarracao;
  const refs = am?.refs.map((id) => acharReferencia(elementos, id));
  if (!am || !refs?.[0] || refs.includes(undefined)) return [];
  const p = pontoMedido(v);
  if (am.tipo === 'triangulacao') return refs[1] ? [{ de: refs[0], ate: p, medida: am.medidas[0] }, { de: refs[1], ate: p, medida: am.medidas[1] }] : [];
  // Primeiro ao longo da referência, depois para o lado.
  const { giro } = eixoDaReferencia(elementos, refs[0]);
  const joelho = soma(refs[0], girar({ x: girar(sub(p, refs[0]), -giro).x, y: 0 }, giro));
  return [{ de: refs[0], ate: joelho, medida: am.medidas[0] }, { de: joelho, ate: p, medida: am.medidas[1] }];
}

// ---------------------------------------------------------------- pontos fixos

/** A primeira letra livre: A, B… Z, AA, AB. */
export function proximaLetra(elementos: readonly Elemento[]): string {
  const usadas = new Set(doTipo(elementos, 'referencia').map((r) => r.letra.toUpperCase()));
  for (let i = 0; ; i++) {
    const letra = (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
    if (!usadas.has(letra)) return letra;
  }
}

export const referenciasEmOrdem = (elementos: readonly Elemento[]): Referencia[] =>
  doTipo(elementos, 'referencia').sort((a, b) => a.letra.length - b.letra.length || a.letra.localeCompare(b.letra));

/** Vestígios amarrados a um ponto fixo. */
export const amarradosEm = (croqui: Croqui, idDaReferencia: string): Vestigio[] =>
  doTipo(croqui.elementos, 'vestigio').filter((v) => v.amarracao?.refs.includes(idDaReferencia));

// ---------------------------------------------------------------- texto

/** Pontos que dá para medir neste vestígio, além do centro. */
export const pontosMediveis = (v: Pick<Vestigio, 'medir'>): Amarracao['ponto'][] => ({ centro: [], cantos: ['no', 'ne', 'so', 'se'], pontas: ['n', 's'] })[v.medir] as Amarracao['ponto'][];

const NOME_DO_CANTO = { no: 'Canto dianteiro esquerdo', ne: 'Canto dianteiro direito', so: 'Canto traseiro esquerdo', se: 'Canto traseiro direito' } as const;

/** A ponta de uma marca é dita pelo lado da folha: chamar de início ou fim seria afirmar um sentido. */
export function nomeDoPonto(v: Pick<Vestigio, 'largura' | 'altura' | 'giro'>, ponto: Amarracao['ponto']): string {
  if (ponto === 'c') return 'Centro';
  if (ponto !== 'n' && ponto !== 's') return NOME_DO_CANTO[ponto];
  const d = desvioDoPonto(v, ponto);
  if (Math.abs(d.x) > Math.abs(d.y)) return d.x < 0 ? 'Ponta esquerda' : 'Ponta direita';
  return d.y < 0 ? 'Ponta de cima' : 'Ponta de baixo';
}

/**
 * "3,20 m de A e 4,15 m de B". Nas coordenadas diz também para onde cada uma foi medida. `sinal` acrescenta os
 * asteriscos da medida informada.
 */
export function textoDaAmarracao(elementos: readonly Elemento[], v: Vestigio, sinal: (m: MedidaDaAmarracao) => string = () => ''): string {
  const am = v.amarracao;
  const [a, b] = am?.refs.map((id) => acharReferencia(elementos, id)) ?? [];
  if (!am || !a) return '';
  const m = (i: 0 | 1) => escreverMedida(am.medidas[i].valor, am.medidas[i].casas) + sinal(am.medidas[i]);
  const canto = am.ponto === 'c' ? '' : `${nomeDoPonto(v, am.ponto)}: `;
  if (am.tipo === 'triangulacao') return b ? `${canto}${m(0)} de ${a.letra} e ${m(1)} de ${b.letra}` : '';
  const { ao } = eixoDaReferencia(elementos, a);
  const sentidos = {
    parede: ['ao longo da parede', 'perpendicular a ela'],
    via: ['ao longo da via', 'perpendicular a ela'],
    folha: ['na horizontal do croqui', 'na vertical'],
  }[ao];
  return `${canto}${canto ? 'a' : 'A'} partir de ${a.letra}, ${m(0)} ${sentidos[0]} e ${m(1)} ${sentidos[1]}`;
}
