// Regras de apresentação das medidas. É aqui que se garante que uma medida calculada nunca aparece como
// aferida e que um croqui sem calibração não mostra número tirado do desenho.
import { ligacoes } from './amarracao.ts';
import { calibracoesDe, tracadaNaFoto } from './calibracao.ts';
import { metrosPorMm } from './escala.ts';
import { direcao, distancia, vetorial } from './geometria.ts';
import { escreverMedida } from './numeros.ts';
import { comprimento, medidaDigitada, paredesEmSequencia, paredesLigadas, sentido, voltaFechada } from './paredes.ts';
import { type Cota, type Croqui, doTipo, type Elemento, type Medida, type MedidaDaAmarracao, type MedidaDaVia, type Parede, type Vestigio, type Via, visivel } from './tipos.ts';
import { lugaresDasMedidas, medidasQueDefinem } from './vias.ts';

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

/** A distância até um ponto fixo não conta: ela localiza o vestígio, mas não diz o tamanho do desenho. */
export const temMedidaDigitada = (croqui: Croqui): boolean =>
  mediveis(croqui).some((e) => medidaDigitada(e.medida)) || doTipo(croqui.elementos, 'via').some((v) => Object.values(v.medidas).some(medidaDigitada));

/** Medidas que faltam para o desenho das vias ter o tamanho do local. O comprimento não entra: ele é só um recorte. */
export const viasPorMedir = lembrar((croqui): { via: Via; campo: MedidaDaVia }[] =>
  doTipo(croqui.elementos, 'via').flatMap((via) =>
    medidasQueDefinem(via).filter((campo) => !via.medidas[campo] || !medidaDigitada(via.medidas[campo])).map((campo) => ({ via, campo })),
  ),
);

/** Duas direções a menos de 3 graus uma da outra são a mesma. */
const PARALELAS = Math.sin((3 * Math.PI) / 180);

/**
 * Paredes que faltam medir para o croqui poder ter escala. Em cada cômodo, cada direção precisa de ao menos uma
 * medida digitada: com a largura medida e o comprimento inventado pelo modelo, o desenho não está em escala. A
 * medida de um cômodo não vale para o cômodo ao lado. Já a divisória, uma parede só apoiada em outras, não
 * forma cômodo: valem as medidas da casa. A distância digitada de um objeto até a parede não conta, porque não
 * diz o tamanho do cômodo. A parede traçada por cima de foto ou planta calibrada já tem o tamanho dela.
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
      if (tracadaNaFoto(croqui.elementos, v)) continue;
      if (medidas.some((d) => Math.abs(vetorial(d, sentido(v))) < PARALELAS)) continue;
      faltam.add(v);
      medidas.push(sentido(v));
    }
  }
  return [...faltam];
});

export type MotivoSemEscala = 'nao-declarada' | 'sem-medida' | 'imagem' | 'perspectiva' | 'divergencia' | 'amarracao';

const motivosDoDesenho = lembrar((croqui): MotivoSemEscala[] => {
  const motivos: MotivoSemEscala[] = [];
  const fotos = doTipo(croqui.elementos, 'imagem');
  if (fotos.some((f) => f.perspectiva)) motivos.push('perspectiva');
  if (fotos.some((f) => !f.perspectiva && calibracoesDe(croqui.elementos, f).length === 0)) motivos.push('imagem');
  if (!temMedidaDigitada(croqui) || paredesPorMedir(croqui).length > 0 || viasPorMedir(croqui).length > 0) motivos.push('sem-medida');
  if (divergencias(croqui).length > 0) motivos.push('divergencia');
  if (!croqui.emEscala) motivos.push('nao-declarada');
  return motivos;
});

/** O desenho tem o tamanho do local? Só então dá para pôr um vestígio no lugar pelas distâncias. */
export const desenhoEmEscala = (croqui: Croqui): boolean => motivosDoDesenho(croqui).length === 0;

/** Vestígios amarrados que não estão onde as distâncias dizem: falta escolher o lugar, ou nenhum lugar serve. */
export const foraDoLugar = lembrar((croqui): Vestigio[] => {
  if (!desenhoEmEscala(croqui)) return [];
  const mm = metrosPorMm(croqui.folha);
  return doTipo(croqui.elementos, 'vestigio').filter((v) => ligacoes(croqui.elementos, v).some((l) => !confere(l.medida.valor, distancia(l.de, l.ate), mm)));
});

/** Por que o croqui não pode ter barra de escala. Vazio quando pode. */
export const motivosSemEscala = lembrar((croqui): MotivoSemEscala[] => (foraDoLugar(croqui).length > 0 ? ['amarracao'] : motivosDoDesenho(croqui)));

/** A barra de escala e as medidas calculadas só existem quando isto é verdadeiro. */
export const temEscala = (croqui: Croqui): boolean => motivosSemEscala(croqui).length === 0;

/** As linhas da amarração deste vestígio saem na imagem? Não enquanto o marcador estiver fora do lugar delas. */
export const mostraAmarracao = (croqui: Croqui, v: Vestigio): boolean =>
  !!v.amarracao && !foraDoLugar(croqui).includes(v) && croqui.saida.amarracao && visivel(croqui, v) && croqui.camadas.medidas.visivel;

const aparece = (croqui: Croqui, e: Medivel): boolean => (e.tipo === 'parede' ? e.mostrarMedida : e.mostrar) && visivel(croqui, e);

/** Todas as medidas que aparecem na imagem, em qualquer tipo de elemento. */
function medidasNaImagem(croqui: Croqui): (Medida | MedidaDaAmarracao)[] {
  return croqui.elementos.flatMap((e: Elemento): (Medida | MedidaDaAmarracao)[] => {
    if (e.tipo === 'parede' || e.tipo === 'cota') return aparece(croqui, e) ? [e.medida] : [];
    if (e.tipo === 'via') return e.mostrarMedidas && visivel(croqui, e) && croqui.camadas.medidas.visivel ? lugaresDasMedidas(e).flatMap((l) => e.medidas[l.campo] ?? []) : [];
    if (e.tipo === 'vestigio') return mostraAmarracao(croqui, e) ? ligacoes(croqui.elementos, e).map((l) => l.medida) : [];
    return [];
  });
}

/** Fontes das medidas informadas, na ordem em que aparecem. A primeira leva *, a segunda **, e assim por diante. */
export const fontesInformadas = lembrar((croqui): string[] => [
  ...new Set(medidasNaImagem(croqui).flatMap((m) => (m.tipo === 'informada' ? [m.fonte] : []))),
]);

export interface TextoDaMedida {
  texto: string;
  /** Calculada sai em itálico e linha tracejada. */
  calculada: boolean;
}

/** Casas decimais de uma medida calculada: centímetros num cômodo, decímetros numa via. */
export const casasDaCalculada = (mm: number): number => (mm > 0.35 ? 1 : 2);

/** Como a medida aparece na folha. Null quando ela não pode aparecer. */
export function textoDaMedida(medida: Medida | MedidaDaAmarracao, noDesenho: number, comEscala: boolean, fontes: readonly string[], mm: number): TextoDaMedida | null {
  switch (medida.tipo) {
    case 'aferida':
      return { texto: escreverMedida(medida.valor, medida.casas), calculada: false };
    case 'informada':
      return { texto: escreverMedida(medida.valor, medida.casas) + '*'.repeat(fontes.indexOf(medida.fonte) + 1), calculada: false };
    case 'calculada':
      return comEscala ? { texto: `≈${escreverMedida(noDesenho, casasDaCalculada(mm))}`, calculada: true } : null;
  }
}

/** Vai para a imagem enquanto a fonte não é escrita: a medida informada nunca fica passando por aferida. */
export const FONTE_PENDENTE = 'fonte a indicar';

export const notaDaFonte = (fonte: string, i: number): string => `${'*'.repeat(i + 1)} informada, não aferida no local: ${fonte}`;

/** Notas do rodapé que explicam os sinais usados nas medidas. */
export function notasDasMedidas(croqui: Croqui): string[] {
  const notas: string[] = [];
  if (temEscala(croqui) && mediveis(croqui).some((e) => e.medida.tipo === 'calculada' && aparece(croqui, e))) {
    notas.push('≈ calculada pelo desenho, não aferida no local');
  }
  fontesInformadas(croqui).forEach((fonte, i) => notas.push(notaDaFonte(fonte, i)));
  return notas;
}
