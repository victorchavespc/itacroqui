import { describe, expect, it } from 'vitest';
import {
  acompanharAberturas,
  comprimento,
  corpoDaParede,
  definirComprimento,
  espessuraParaFora,
  moverCanto,
  moverParedes,
  paredesGiraveis,
  paredesLigadas,
  quinas,
} from '../../src/dominio/paredes.ts';
import { distancia } from '../../src/dominio/geometria.ts';
import type { Abertura, Parede } from '../../src/dominio/tipos.ts';
import { aferida, aoLado, comodo, parede } from './apoio.ts';

const por = (ps: Parede[], id: string) => ps.find((w) => w.id === id)!;

describe('comprimento digitado', () => {
  it('muda a parede e mantém o cômodo retangular', () => {
    const r = definirComprimento(comodo(), 'norte', 4.2);
    expect(comprimento(por(r, 'norte'))).toBeCloseTo(4.2, 12);
    expect(por(r, 'leste').a).toEqual({ x: 4.2, y: 0 });
    expect(por(r, 'leste').b).toEqual({ x: 4.2, y: 3 });
    expect(comprimento(por(r, 'leste'))).toBeCloseTo(3, 12);
    expect(comprimento(por(r, 'sul'))).toBeCloseTo(4.2, 12);
  });

  it('vale para qualquer parede do cômodo, inclusive as desenhadas ao contrário', () => {
    for (const id of ['norte', 'leste', 'sul', 'oeste']) {
      const r = definirComprimento(comodo(), id, 5.37);
      expect(comprimento(por(r, id))).toBeCloseTo(5.37, 12);
      expect(r.every((w, i) => distancia(w.b, r[(i + 1) % 4]!.a) < 1e-9)).toBe(true);
    }
  });

  it('leva junto a divisória apoiada na parede que andou, sem mexer na que está parada', () => {
    const com = [...comodo(), parede('divisoria', 2, 1.5, 4, 1.5), parede('outra', 1, 0, 1, 3)];
    const r = definirComprimento(com, 'norte', 5);
    expect(por(r, 'divisoria')).toMatchObject({ a: { x: 3, y: 1.5 }, b: { x: 5, y: 1.5 } });
    expect(por(r, 'outra').a).toEqual({ x: 1, y: 0 });
  });

  it('a divisória que vai de uma parede à outra estica e continua encostada nas duas', () => {
    const r = definirComprimento([...comodo(), parede('divisoria', 0, 1.5, 4, 1.5)], 'norte', 5);
    expect(por(r, 'divisoria')).toMatchObject({ a: { x: 0, y: 1.5 }, b: { x: 5, y: 1.5 } });
  });

  // Mais curto, do mesmo tamanho e mais comprido que o primeiro cômodo.
  it.each([1.8, 3, 4])('o cômodo vizinho, com %s m, anda junto e não muda de tamanho', (c) => {
    for (const medido of [true, false]) {
      const antes = [...comodo(), ...aoLado(2.4, c, medido)];
      const r = definirComprimento(antes, 'norte', 5);
      for (const id of ['norte2', 'leste2', 'sul2', 'oeste2']) {
        expect(por(r, id).a.x - por(antes, id).a.x).toBeCloseTo(1, 12);
        expect(por(r, id).b.x - por(antes, id).b.x).toBeCloseTo(1, 12);
        expect(por(r, id).a.y).toBe(por(antes, id).a.y);
      }
      expect(comprimento(por(r, 'sul'))).toBeCloseTo(5, 12);
      // Mudar o segundo não mexe no primeiro.
      const s = definirComprimento(antes, 'norte2', 3);
      expect(s.slice(0, 4)).toEqual(antes.slice(0, 4));
      expect(comprimento(por(s, 'sul2'))).toBeCloseTo(3, 12);
    }
  });

  it('havendo escolha, estica a parede que não tem medida digitada', () => {
    const pts = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]] as const;
    const l = pts.map(([x, y], i) => { const [bx, by] = pts[(i + 1) % 6]!; return parede(`p${i}`, x, y, bx, by, i === 2 ? aferida(2) : undefined); });
    const r = definirComprimento(l, 'p0', 4.5);
    expect(comprimento(r[2]!)).toBeCloseTo(2, 12);
    expect(comprimento(r[4]!)).toBeCloseTo(2.5, 12);
    expect(r.every((w, i) => distancia(w.b, r[(i + 1) % 6]!.a) < 1e-9)).toBe(true);
  });

  it('funciona em cômodo em L', () => {
    const pts = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]] as const;
    const l = pts.map(([x, y], i) => { const [bx, by] = pts[(i + 1) % 6]!; return parede(`p${i}`, x, y, bx, by); });
    const r = definirComprimento(l, 'p0', 4.5);
    expect(comprimento(r[0]!)).toBeCloseTo(4.5, 12);
    expect(comprimento(r[1]!)).toBeCloseTo(2, 12);
    expect(comprimento(r[2]!)).toBeCloseTo(2.5, 12);
    expect(r[4]).toEqual(l[4]);
  });
});

describe('arrastar', () => {
  it('parede ligada só anda de lado e estica as vizinhas', () => {
    const { paredes, impedidas } = moverParedes(comodo(), ['leste'], { x: 0.5, y: 0.8 });
    expect(impedidas).toEqual([]);
    expect(por(paredes, 'leste').a).toEqual({ x: 4.5, y: 0 });
    expect(comprimento(por(paredes, 'norte'))).toBeCloseTo(4.5, 12);
  });

  it('avisa quando mudaria uma medida digitada pelo Perito', () => {
    const com = comodo().map((w) => (w.id === 'norte' ? { ...w, medida: aferida(4) } : w));
    expect(moverParedes(com, ['leste'], { x: 0.5, y: 0 }).impedidas.map((w) => w.id)).toEqual(['norte']);
    expect(moverCanto(com, 'norte', 'b', { x: 5, y: 0 }).impedidas.map((w) => w.id)).toEqual(['norte']);
    expect(moverParedes(com, ['sul'], { x: 0, y: 0.5 }).impedidas).toEqual([]);
  });

  it('o cômodo inteiro anda sem mudar de tamanho', () => {
    const com = comodo().map((w) => ({ ...w, medida: aferida(comprimento(w)) }));
    const ids = paredesLigadas(com, 'sul').map((w) => w.id);
    expect(ids).toHaveLength(4);
    const { paredes, impedidas } = moverParedes(com, ids, { x: 1, y: 2 });
    expect(impedidas).toEqual([]);
    expect(por(paredes, 'norte').a).toEqual({ x: 1, y: 2 });
  });

  it('o cômodo sai do lado do outro sem puxar nem deformar o vizinho', () => {
    const antes = [...comodo(), ...aoLado()];
    const segundo = moverParedes(antes, ['norte2', 'leste2', 'sul2', 'oeste2'], { x: 1, y: 1 });
    expect(segundo.paredes.slice(0, 4)).toEqual(antes.slice(0, 4));
    expect(por(segundo.paredes, 'oeste2').b).toEqual({ x: 5.15, y: 1 });
    const primeiro = moverParedes(antes, ['norte', 'leste', 'sul', 'oeste'], { x: -1, y: 0 });
    expect(primeiro.paredes.slice(4)).toEqual(antes.slice(4));
    expect([...segundo.impedidas, ...primeiro.impedidas]).toEqual([]);
  });

  it('gira o cômodo encostado em outro, mas não uma parede só', () => {
    const casa = [...comodo(), parede('divisoria', 2, 0, 2, 3), ...aoLado()];
    expect(paredesGiraveis(casa, ['norte2', 'leste2', 'sul2', 'oeste2']).size).toBe(4);
    expect(paredesGiraveis(casa, ['norte', 'leste', 'sul', 'oeste', 'divisoria']).size).toBe(5);
    expect(paredesGiraveis(casa, ['leste']).size).toBe(0);
    expect(paredesGiraveis(casa, ['divisoria']).size).toBe(0);
    expect(paredesGiraveis([parede('muro', 0, 0, 3, 0)], ['muro']).size).toBe(1);
  });
});

describe('espessura', () => {
  it('cresce para fora, sem comer a medida interna', () => {
    for (const w of comodo()) {
      const [, , c, d] = corpoDaParede(w);
      for (const p of [c, d]) expect(p.x < -0.1 || p.x > 4.1 || p.y < -0.1 || p.y > 3.1).toBe(true);
    }
  });

  it('é corrigida quando a última parede fecha o cômodo, em qualquer sentido', () => {
    const horario = comodo().map((w, i) => ({ ...w, lado: (i % 2 ? 1 : -1) as 1 | -1 }));
    expect(espessuraParaFora(horario, 'oeste').every((w) => w.lado === 1)).toBe(true);
    const anti = comodo().map((w) => ({ ...w, a: w.b, b: w.a }));
    expect(espessuraParaFora(anti, 'norte').every((w) => w.lado === -1)).toBe(true);
  });

  it('fecha as quatro quinas', () => {
    expect(quinas(comodo())).toHaveLength(4);
    expect(quinas(comodo())[0]).toContainEqual({ x: 4.15, y: -0.15 });
  });
});

describe('aberturas', () => {
  const porta: Abertura = { id: 'p', tipo: 'abertura', parede: 'sul', posicao: 1, largura: 0.8, simbolo: 'porta', espelhar: false, paraFora: false, travado: false };
  it('a porta fica no mesmo lugar do cômodo quando a parede estica', () => {
    const antes = comodo();
    const depois = definirComprimento(antes, 'norte', 5);
    // A parede sul vai do leste para o oeste: o centro da porta estava em x = 3 e continua lá.
    expect(acompanharAberturas([porta], antes, depois)[0]!.posicao).toBeCloseTo(2, 12);
  });
  it('não sai da parede quando ela encolhe', () => {
    const antes = comodo();
    const depois = definirComprimento(antes, 'norte', 1);
    expect(acompanharAberturas([porta], antes, depois)[0]!.posicao).toBeCloseTo(0.4, 12);
  });
});
