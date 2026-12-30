import { describe, expect, it } from 'vitest';
import {
  ajustarFolha,
  ALTURA_MAXIMA_MM,
  barraDeEscala,
  crescerFolha,
  LARGURA_MM,
  LARGURA_PX,
  MARGEM_MM,
  metrosPorMm,
} from '../../src/dominio/escala.ts';
import type { Caixa } from '../../src/dominio/geometria.ts';

const caixa = (x: number, y: number, largura: number, altura: number): Caixa => ({ x, y, largura, altura });

it('16 cm a 300 dpi', () => {
  expect(LARGURA_PX).toBe(1890);
});

describe('folha', () => {
  it('fica justa ao desenho, centrada, com a margem de papel', () => {
    const f = ajustarFolha(caixa(0, 0, 6.4, 4.8), () => caixa(1, 2, 5, 3));
    const mm = metrosPorMm(f);
    expect(f.largura).toBeCloseTo(LARGURA_MM * mm, 9);
    expect(f.x + f.largura / 2).toBeCloseTo(3.5, 9);
    expect(f.y + f.altura / 2).toBeCloseTo(3.5, 9);
    expect((1 - f.x) / mm).toBeCloseTo(MARGEM_MM, 6);
  });

  it('desenho comprido é limitado pela altura, para caber numa página do Word', () => {
    const f = ajustarFolha(caixa(0, 0, 6.4, 4.8), () => caixa(0, 0, 2, 20));
    expect(f.altura / metrosPorMm(f)).toBeCloseTo(ALTURA_MAXIMA_MM, 6);
  });

  it('converge mesmo com textos, que têm tamanho fixo no papel', () => {
    const medir = (mm: number) => caixa(-20 * mm, -8 * mm, 4 + 40 * mm, 3 + 16 * mm);
    const f = ajustarFolha(caixa(0, 0, 6.4, 4.8), medir);
    const mm = metrosPorMm(f);
    expect((medir(mm).largura + 2 * MARGEM_MM * mm) / mm).toBeCloseTo(LARGURA_MM, 3);
  });

  it('só cresce quando o desenho passa da margem, e nunca encolhe', () => {
    const f = caixa(0, 0, 6.4, 4.8);
    expect(crescerFolha(f, () => caixa(1, 1, 2, 2))).toBe(f);
    expect(crescerFolha(f, () => null)).toBe(f);
    const maior = crescerFolha(f, () => caixa(1, 1, 9, 2));
    expect(maior.largura).toBeGreaterThan(9);
    expect(maior.x).toBeLessThanOrEqual(0.3);
    expect(crescerFolha(maior, () => caixa(1, 1, 9, 2))).toBe(maior);
  });
});

describe('barra de escala', () => {
  it('tem o tamanho certo no papel, com números redondos', () => {
    for (const largura of [0.3, 1, 5.2, 6.4, 17, 80, 300, 5000]) {
      const mm = metrosPorMm({ largura });
      const b = barraDeEscala({ largura });
      expect(b.trechoMm * mm).toBeCloseTo(b.trecho, 9);
      expect(2 * b.trechoMm).toBeLessThanOrEqual(70);
      expect(2 * b.trechoMm).toBeGreaterThan(27);
      expect(Number(b.trecho.toExponential().split('e')[0])).toSatisfy((n: number) => [1, 2, 5].includes(Math.round(n * 1000) / 1000));
    }
  });

  it('escolhe a unidade', () => {
    expect(barraDeEscala({ largura: 5 }).rotulos).toEqual(['0', '1', '2\u00a0m']);
    expect(barraDeEscala({ largura: 6.4 }).rotulos).toEqual(['0', '1', '2\u00a0m']);
    expect(barraDeEscala({ largura: 3 }).rotulos).toEqual(['0', '0,5', '1\u00a0m']);
    expect(barraDeEscala({ largura: 1 }).rotulos[2]).toMatch(/cm$/);
    expect(barraDeEscala({ largura: 9000 }).rotulos[2]).toMatch(/km$/);
  });
});
