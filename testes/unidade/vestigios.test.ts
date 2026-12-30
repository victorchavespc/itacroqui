import { describe, expect, it } from 'vitest';
import { duplicar, remover } from '../../src/dominio/croqui.ts';
import { definirNumero, emOrdem, moverNaOrdem, proximoNumero, renumerar, travarNumeracao } from '../../src/dominio/vestigios.ts';
import { cota, croquiCom, vestigio } from './apoio.ts';

const tres = () => croquiCom([vestigio('a', 1), vestigio('b', 2), vestigio('c', 3)]);
const lista = (c: ReturnType<typeof tres>) => emOrdem(c.elementos).map((v) => `${v.numero}${v.id}`);

describe('numeração automática', () => {
  it('fecha o buraco quando um vestígio é apagado', () => {
    expect(lista(renumerar(remover(tres(), ['b'])))).toEqual(['1a', '2c']);
  });
  it('troca a ordem na legenda', () => {
    expect(lista(moverNaOrdem(tres(), 'c', -1))).toEqual(['1a', '2c', '3b']);
    expect(lista(moverNaOrdem(tres(), 'a', -1))).toEqual(['1a', '2b', '3c']);
  });
  it('a cópia recebe o próximo número', () => {
    const { croqui } = duplicar(tres(), ['a'], { x: 0.2, y: 0.2 });
    expect(emOrdem(croqui.elementos).map((v) => v.numero)).toEqual([1, 2, 3, 4]);
  });
});

describe('numeração travada', () => {
  it('não muda os números das plaquetas quando um é apagado', () => {
    const c = travarNumeracao(tres(), true);
    expect(lista(renumerar(remover(c, ['b'])))).toEqual(['1a', '3c']);
    expect(proximoNumero(c.elementos)).toBe(4);
  });
  it('digitar um número trava a sequência', () => {
    const c = definirNumero(tres(), 'b', 7)!;
    expect(c.numeracaoTravada).toBe(true);
    expect(lista(renumerar(c))).toEqual(['1a', '3c', '7b']);
  });
  it('não aceita número repetido nem inválido', () => {
    expect(definirNumero(tres(), 'b', 3)).toBeNull();
    expect(definirNumero(tres(), 'b', 0)).toBeNull();
    expect(definirNumero(tres(), 'b', 1.5)).toBeNull();
  });
  it('ao destravar, volta para 1, 2, 3', () => {
    expect(lista(travarNumeracao(definirNumero(tres(), 'b', 7)!, false))).toEqual(['1a', '2c', '3b']);
  });
});

it('apagar o vestígio apaga a cota presa nele', () => {
  const presa = { ...cota('m', 0, 0, 1, 1), b: { x: 1, y: 1, ancora: { id: 'a', ponto: 'c' } } };
  expect(remover(croquiCom([vestigio('a', 1), presa]), ['a']).elementos).toEqual([]);
});
