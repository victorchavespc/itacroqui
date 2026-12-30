import { describe, expect, it } from 'vitest';
import { escreverCurto, escreverMedida, lerGraus, lerMedida } from '../../src/dominio/numeros.ts';

describe('ler medida', () => {
  it.each([
    ['4,20', 4.2, 2],
    ['4.2', 4.2, 1],
    ['4,20 m', 4.2, 2],
    ['4,20m', 4.2, 2],
    [' 3 ', 3, 0],
    ['85cm', 0.85, 2],
    ['85,5 cm', 0.855, 3],
    ['9mm', 0.009, 3],
    ['0,9', 0.9, 1],
  ])('%s', (texto, valor, casas) => {
    expect(lerMedida(texto)).toEqual({ valor, casas });
  });

  it.each(['', 'abc', '0', '-3', '1,2,3', '4,20 km', '1e3', '999999999', '4 20 x'])('recusa %j', (texto) => {
    expect(lerMedida(texto)).toBeNull();
  });
});

describe('escrever medida', () => {
  it('usa vírgula e espaço que não quebra antes da unidade, com as casas digitadas', () => {
    expect(escreverMedida(4.2, 2)).toBe('4,20\u00a0m');
    expect(escreverMedida(4.2, 1)).toBe('4,2\u00a0m');
    expect(escreverMedida(3, 0)).toBe('3\u00a0m');
    expect(escreverCurto(0.5)).toBe('0,5');
    // O milímetro só aparece quando foi digitado ou quando o objeto é pequeno.
    expect(escreverCurto(2.49713)).toBe('2,5');
    expect(escreverCurto(2.497)).toBe('2,497');
    expect(escreverCurto(0.01934)).toBe('0,019');
  });

  it('devolve exatamente o que o Perito digitou', () => {
    for (const texto of ['4,20', '3,755', '12', '0,85', '7,1']) {
      const m = lerMedida(texto)!;
      expect(escreverMedida(m.valor, m.casas)).toBe(`${texto}\u00a0m`);
    }
  });
});

it('ler graus', () => {
  expect(lerGraus('45°')).toBe(45);
  expect(lerGraus('-12,5')).toBe(-12.5);
  expect(lerGraus('400')).toBeNull();
  expect(lerGraus('x')).toBeNull();
});
