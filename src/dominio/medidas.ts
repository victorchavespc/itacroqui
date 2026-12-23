// Regras de apresentação das medidas. É aqui que se garante que uma medida calculada nunca aparece como
// aferida e que um croqui sem calibração não mostra número tirado do desenho.
import { metrosPorMm } from './escala.ts';
import { direcao, distancia, vetorial } from './geometria.ts';
import { escreverMedida } from './numeros.ts';
import { comprimento, medidaDigitada, paredesEmSequencia, paredesLigadas, sentido, voltaFechada } from './paredes.ts';
import { type Cota, type Croqui, doTipo, type Medida, type Parede, visivel } from './tipos.ts';

export type Medivel = Parede | Cota;

/** O croqui nunca é alterado, só substituído; então cada resposta vale enquanto ele existir. */
function lembrar<T>(calcular: (croqui: Croqui) => T): (croqui: Croqui) => T {
  const respostas = new WeakMap<Croqui, { valor: T }>();
  return (croqui) => {
    let r = respostas.get(croqui);
    if (!r) respostas.set(croqui, (r = { valor: calcular(croqui) }));
    return r.valor;
  };
}

/** Distância entre os pontos no desenho, em metros. */
export const medidaNoDesenho = (e: Medivel): number => (e.tipo === 'parede' ? comprimento(e) : distancia(e.a, e.b));

/** Uma diferença de até 2% ou de 1 mm na imagem, o que for maior, não é visível nem relevante. */
export const tolerancia = (valor: number, mm: number): number => Math.max(valor * 0.02, mm);

export const confere = (valor: number, noDesenho: number, mm: number): boolean =>
  Math.abs(valor - noDesenho) <= tolerancia(valor, mm) + 1e-9;

export interface Divergencia {
  elemento: Medivel;
  digitada: number;
  noDesenho: number;
}

export const mediveis = (croqui: Croqui): Medivel[] => [...doTipo(croqui.elementos, 'parede'), ...doTipo(croqui.elementos, 'cota')];

/** Medidas digitadas que não batem com o desenho. */
export const divergencias = lembrar((croqui): Divergencia[] => {
  const mm = metrosPorMm(croqui.folha);
  return mediveis(croqui).flatMap((elemento) => {
    if (elemento.medida.tipo === 'calculada') return [];
    const noDesenho = medidaNoDesenho(elemento);
    const digitada = elemento.medida.valor;
    return confere(digitada, noDesenho, mm) ? [] : [{ elemento, digitada, noDesenho }];
  });
});

export const temMedidaDigitada = (croqui: Croqui): boolean => mediveis(croqui).some((e) => e.medida.tipo !== 'calculada');

/** Duas direções a menos de 3 graus uma da outra são a mesma. */
const PARALELAS = Math.sin((3 * Math.PI) / 180);

/**
 * Paredes que faltam medir para o croqui poder ter escala. Em cada cômodo, cada direção precisa de ao menos uma
 * medida digitada: com a largura medida e o comprimento inventado pelo modelo, o desenho não está em escala. A
 * medida de um cômodo não vale para o cômodo ao lado. Já a divisória, uma parede só apoiada em outras, não
 * forma cômodo: valem as medidas da casa. A distância digitada de um objeto até a parede não conta, porque não
 * diz o tamanho do cômodo.
 */
export const paredesPorMedir = lembrar((croqui): Parede[] => {
  const paredes = doTipo(croqui.elementos, 'parede');
  const cotas = doTipo(croqui.elementos, 'cota').filter((c) => c.medida.tipo !== 'calculada');
  const voltas = new Map(paredes.map((w) => [w.id, voltaFechada(paredes, w.id)?.ids]));
  const soltas = paredes.filter((w) => !voltas.get(w.id));
  const vistas = new Set<string>();
  const faltam = new Set<Parede>();
  for (const w of paredes) {
    if (vistas.has(w.id)) continue;
    const volta = voltas.get(w.id);
    const comodo = volta ? paredes.filter((v) => volta.includes(v.id)) : paredesEmSequencia(soltas, w.id);
    comodo.forEach((v) => vistas.add(v.id));
    const casa = paredesLigadas(paredes, w.id);
    const valem = comodo.length === 1 ? casa : comodo;
    // Num trecho aberto, vale a distância até as paredes em que ele se apoia; num cômodo fechado, só a de dentro.
    const ate = volta ? comodo : casa;
    const mede = (c: Cota) => {
      const pontas = [c.a.ancora?.id, c.b.ancora?.id];
      return pontas.every((id) => ate.some((v) => v.id === id)) && pontas.some((id) => valem.some((v) => v.id === id));
    };
    const medidas = [...valem.filter((v) => medidaDigitada(v.medida)).map(sentido), ...cotas.filter(mede).map((c) => direcao(c.a, c.b))];
    // A maior de cada direção é a que mais importa medir.
    for (const v of [...comodo].sort((x, y) => comprimento(y) - comprimento(x))) {
      if (medidas.some((d) => Math.abs(vetorial(d, sentido(v))) < PARALELAS)) continue;
      faltam.add(v);
      medidas.push(sentido(v));
    }
  }
  return [...faltam];
});

/** Há foto ou planta ainda não calibrada? A calibração chega na fase 2; até lá, imagem é sempre ilustrativa. */
export const temImagemSemCalibrar = (croqui: Croqui): boolean => croqui.elementos.some((e) => e.tipo === 'imagem');

export type MotivoSemEscala = 'nao-declarada' | 'sem-medida' | 'imagem' | 'divergencia';

/** Por que o croqui não pode ter barra de escala. Vazio quando pode. */
export const motivosSemEscala = lembrar((croqui): MotivoSemEscala[] => {
  const motivos: MotivoSemEscala[] = [];
  if (temImagemSemCalibrar(croqui)) motivos.push('imagem');
  if (!temMedidaDigitada(croqui) || paredesPorMedir(croqui).length > 0) motivos.push('sem-medida');
  if (divergencias(croqui).length > 0) motivos.push('divergencia');
  if (!croqui.emEscala) motivos.push('nao-declarada');
  return motivos;
});

/** A barra de escala e as medidas calculadas só existem quando isto é verdadeiro. */
export const temEscala = (croqui: Croqui): boolean => motivosSemEscala(croqui).length === 0;

/** Fontes das medidas informadas, na ordem em que aparecem. A primeira leva *, a segunda **, e assim por diante. */
export const fontesInformadas = lembrar((croqui): string[] => {
  const fontes: string[] = [];
  for (const e of mediveis(croqui)) {
    if (e.medida.tipo !== 'informada' || !aparece(croqui, e)) continue;
    if (!fontes.includes(e.medida.fonte)) fontes.push(e.medida.fonte);
  }
  return fontes;
});

const aparece = (croqui: Croqui, e: Medivel): boolean => (e.tipo === 'parede' ? e.mostrarMedida : true) && visivel(croqui, e);

export interface TextoDaMedida {
  texto: string;
  /** Calculada sai em itálico e linha tracejada. */
  calculada: boolean;
}

/** Casas decimais de uma medida calculada: centímetros num cômodo, decímetros numa via. */
export const casasDaCalculada = (mm: number): number => (mm > 0.35 ? 1 : 2);

/** Como a medida aparece na folha. Null quando ela não pode aparecer. */
export function textoDaMedida(medida: Medida, noDesenho: number, comEscala: boolean, fontes: readonly string[], mm: number): TextoDaMedida | null {
  switch (medida.tipo) {
    case 'aferida':
      return { texto: escreverMedida(medida.valor, medida.casas), calculada: false };
    case 'informada':
      return { texto: escreverMedida(medida.valor, medida.casas) + '*'.repeat(fontes.indexOf(medida.fonte) + 1), calculada: false };
    case 'calculada':
      return comEscala ? { texto: `≈${escreverMedida(noDesenho, casasDaCalculada(mm))}`, calculada: true } : null;
  }
}

/** Notas do rodapé que explicam os sinais usados nas medidas. */
export function notasDasMedidas(croqui: Croqui): string[] {
  const notas: string[] = [];
  if (temEscala(croqui) && mediveis(croqui).some((e) => e.medida.tipo === 'calculada' && aparece(croqui, e))) {
    notas.push('≈ calculada pelo desenho, não aferida no local');
  }
  fontesInformadas(croqui).forEach((fonte, i) => notas.push(`${'*'.repeat(i + 1)} informada, não aferida no local: ${fonte}`));
  return notas;
}
