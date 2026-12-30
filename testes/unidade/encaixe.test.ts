import { describe, expect, it } from 'vitest';
import { encaixarAbertura, encaixarObjeto, encaixarPonto } from '../../src/dominio/encaixe.ts';
import { resolverCotas } from '../../src/dominio/ancoras.ts';
import { mover } from '../../src/dominio/croqui.ts';
import type { Cota, SimboloNoCroqui } from '../../src/dominio/tipos.ts';
import { comodo, cota, croquiCom, vestigio } from './apoio.ts';

const TOL = 0.12;
const cama: SimboloNoCroqui = { id: 'cama', tipo: 'simbolo', simbolo: 'cama', x: 2, y: 1.2, giro: 0, largura: 1.4, altura: 1.9, espelhar: false, travado: false };

describe('ponto', () => {
  const c = croquiCom(comodo());
  it('gruda no canto interno do cômodo', () => {
    const e = encaixarPonto(c, { x: 0.05, y: 0.04 }, TOL);
    expect(e).toMatchObject({ tipo: 'ponto', ponto: { x: 0, y: 0 } });
    expect(e.ancora?.ponto).toMatch(/^[ab]$/);
  });
  it('gruda na face da parede', () => {
    const e = encaixarPonto(c, { x: 1.3, y: 0.06 }, TOL);
    expect(e.tipo).toBe('parede');
    expect(e.ponto).toEqual({ x: 1.3, y: 0 });
  });
  it('acha a perpendicular até a parede: a distância que a trena mede', () => {
    const e = encaixarPonto(c, { x: 1.55, y: 0.03 }, TOL, { origem: { x: 1.5, y: 2 }, ancoraDaOrigem: { id: 'v', ponto: 'c' } });
    expect(e.ancora).toEqual({ id: 'norte', ponto: 'pe' });
    expect(e.ponto.x).toBeCloseTo(1.5, 9);
  });
  it('gruda em ângulo reto e para na altura de um canto', () => {
    const vazio = encaixarPonto(croquiCom([]), { x: 3, y: 0.05 }, TOL, { origem: { x: 0, y: 0 }, angulos: true });
    expect(vazio).toMatchObject({ tipo: 'angulo', ponto: { x: 3, y: 0 } });
    const comCanto = encaixarPonto(croquiCom([cota('x', 0, 0, 1, 1), ...comodo(4, 3).slice(0, 1)]), { x: 3.95, y: 2.02 }, TOL, { origem: { x: 0, y: 2 }, angulos: true });
    expect(comCanto.ponto.x).toBeCloseTo(4, 9);
    expect(comCanto.guias).toHaveLength(1);
  });
  it('longe de tudo, fica onde o Perito pôs', () => {
    expect(encaixarPonto(c, { x: 1.71, y: 1.33 }, TOL)).toMatchObject({ tipo: 'livre', ponto: { x: 1.71, y: 1.33 } });
  });
});

describe('objeto', () => {
  const c = croquiCom([...comodo(), cama]);
  it('encosta na parede', () => {
    const r = encaixarObjeto(c, { ...cama, x: 2, y: 1.0 }, TOL, ['cama']);
    expect(1.0 + r.dy).toBeCloseTo(0.95, 9);
  });
  it('encosta no canto, em duas paredes', () => {
    const r = encaixarObjeto(c, { ...cama, x: 0.75, y: 0.9 }, TOL, ['cama']);
    expect(0.75 + r.dx).toBeCloseTo(0.7, 9);
    expect(0.9 + r.dy).toBeCloseTo(0.95, 9);
  });
  it('girado, encosta pelo lado certo', () => {
    const r = encaixarObjeto(c, { ...cama, giro: 90, x: 1.0, y: 1.5 }, TOL, ['cama']);
    expect(1.0 + r.dx).toBeCloseTo(0.95, 9);
  });
  it('alinha com outro objeto e mostra a guia', () => {
    const r = encaixarObjeto(c, { x: 2.04, y: 2.6, largura: 0.5, altura: 0.4, giro: 0 }, TOL, ['mesa']);
    expect(2.04 + r.dx).toBeCloseTo(2, 9);
    expect(r.guias).toHaveLength(1);
  });
});

describe('porta e janela', () => {
  const c = croquiCom(comodo());
  it('vai para a parede mais próxima e não sai dela', () => {
    expect(encaixarAbertura(c, { x: 3.99, y: 0.2 }, 0.8, 0.05)).toMatchObject({ parede: 'leste', posicao: 0.4 });
  });
  it('gruda no meio', () => {
    expect(encaixarAbertura(c, { x: 2.04, y: -0.05 }, 0.8, 0.1)).toMatchObject({ parede: 'norte', posicao: 2 });
  });
});

describe('cota presa', () => {
  const presa: Cota = {
    ...cota('m', 0, 1, 1, 1),
    a: { x: 0, y: 1, ancora: { id: 'oeste', ponto: 'pe' } },
    b: { x: 1, y: 1, ancora: { id: 'v', ponto: 'c' } },
  };
  it('acompanha o vestígio e continua perpendicular à parede', () => {
    const c = croquiCom([...comodo(), vestigio('v', 1), presa]);
    const depois = resolverCotas(mover(c, ['v'], { x: 0.5, y: 0.7 }).croqui);
    expect(depois.elementos.at(-1)).toMatchObject({ a: { x: 0, y: 1.7 }, b: { x: 1.5, y: 1.7 } });
  });
});
