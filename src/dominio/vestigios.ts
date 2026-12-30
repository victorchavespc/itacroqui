// Numeração dos vestígios. O número é gravado em cada um; no modo automático a sequência se refaz sozinha.
import { type Croqui, doTipo, type Elemento, type Vestigio } from './tipos.ts';

/** Vestígios na ordem da legenda. */
export const emOrdem = (elementos: readonly Elemento[]): Vestigio[] =>
  doTipo(elementos, 'vestigio').sort((a, b) => a.numero - b.numero);

export const proximoNumero = (elementos: readonly Elemento[]): number =>
  Math.min(999, Math.max(0, ...doTipo(elementos, 'vestigio').map((v) => v.numero)) + 1);

function comNumeros(croqui: Croqui, numeros: ReadonlyMap<string, number>): Croqui {
  let mudou = false;
  const elementos = croqui.elementos.map((e) => {
    const numero = numeros.get(e.id);
    if (e.tipo !== 'vestigio' || numero === undefined || numero === e.numero) return e;
    mudou = true;
    return { ...e, numero };
  });
  return mudou ? { ...croqui, elementos } : croqui;
}

/** Fecha os buracos da sequência: 1, 2, 3… Com a numeração travada, não mexe em nada. */
export function renumerar(croqui: Croqui): Croqui {
  if (croqui.numeracaoTravada) return croqui;
  return comNumeros(croqui, new Map(emOrdem(croqui.elementos).map((v, i) => [v.id, i + 1])));
}

/** Troca de lugar com o vizinho na legenda. */
export function moverNaOrdem(croqui: Croqui, id: string, passo: -1 | 1): Croqui {
  const lista = emOrdem(croqui.elementos);
  const i = lista.findIndex((v) => v.id === id);
  const vizinho = lista[i + passo];
  if (i < 0 || !vizinho) return croqui;
  return comNumeros(croqui, new Map([[id, vizinho.numero], [vizinho.id, lista[i]!.numero]]));
}

/** Grava um número digitado, que passa a valer como o da plaqueta. Devolve null se já estiver em uso. */
export function definirNumero(croqui: Croqui, id: string, numero: number): Croqui | null {
  if (!Number.isInteger(numero) || numero < 1 || numero > 999) return null;
  if (doTipo(croqui.elementos, 'vestigio').some((v) => v.id !== id && v.numero === numero)) return null;
  return comNumeros({ ...croqui, numeracaoTravada: true }, new Map([[id, numero]]));
}

export const travarNumeracao = (croqui: Croqui, travada: boolean): Croqui => renumerar({ ...croqui, numeracaoTravada: travada });
