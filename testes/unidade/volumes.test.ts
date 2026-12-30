import { describe, expect, it } from 'vitest';
import { achatar } from '../../src/biblioteca/contorno.ts';
import { ALTURA_DA_PAREDE, lugarDoMotorista, PAREDE_BAIXA, trechosDaParede, veiculoDoSimbolo } from '../../src/dominio/volumes.ts';
import type { Abertura } from '../../src/dominio/tipos.ts';
import { parede } from './apoio.ts';

const abertura = (simbolo: string, posicao: number, largura: number, naParede = 'w'): Abertura =>
  ({ id: simbolo + posicao, tipo: 'abertura', simbolo, parede: naParede, posicao, largura, espelhar: false, lado: 1, travado: false }) as unknown as Abertura;
const w = parede('w', 0, 0, 5, 0);
const area = (t: { de: number; ate: number; base: number; topo: number }[]) => t.reduce((s, x) => s + (x.ate - x.de) * (x.topo - x.base), 0);

describe('paredes em 3D', () => {
  it('sem abertura é um bloco só', () => {
    expect(trechosDaParede(w, [abertura('porta', 1, 0.8, 'outra')], ALTURA_DA_PAREDE)).toEqual([{ de: 0, ate: 5, base: 0, topo: ALTURA_DA_PAREDE }]);
  });
  it('porta vai até o chão e tem parede por cima; janela tem peitoril', () => {
    const t = trechosDaParede(w, [abertura('janela', 3.5, 1), abertura('porta', 1, 0.8)], ALTURA_DA_PAREDE);
    const na = (x: number) => t.filter((p) => p.de < x && p.ate > x).map((p) => [p.base, p.topo]);
    expect(na(1)).toEqual([[2.1, ALTURA_DA_PAREDE]]);
    expect(na(3.5)).toEqual([[0, 1.1], [2.1, ALTURA_DA_PAREDE]]);
    expect(area(t)).toBeCloseTo(5 * ALTURA_DA_PAREDE - 0.8 * 2.1 - 1, 9);
  });
  it('com as paredes baixas, a porta vira só um vão', () => {
    const t = trechosDaParede(w, [abertura('porta', 1, 0.8)], PAREDE_BAIXA);
    expect(area(t)).toBeCloseTo(4.2 * PAREDE_BAIXA, 9);
  });
  it('abertura que passa da ponta ou da vizinha não gera trecho ao contrário', () => {
    const t = trechosDaParede(w, [abertura('porta', 4.9, 0.8), abertura('porta', 1, 0.8), abertura('porta', 1.3, 0.8)], ALTURA_DA_PAREDE);
    expect(t.every((x) => x.ate > x.de && x.topo > x.base && x.de >= 0 && x.ate <= 5)).toBe(true);
  });
});

describe('veículos em 3D', () => {
  it('reconhece família, posição e ocupantes pelo símbolo', () => {
    expect(veiculoDoSimbolo('hatch-superior')).toEqual({ familia: 'hatch', posicao: 'em-pe', ocupantes: 0 });
    expect(veiculoDoSimbolo('moto-superior-2')).toMatchObject({ familia: 'moto', ocupantes: 2 });
    expect(veiculoDoSimbolo('suv-capotado')).toMatchObject({ posicao: 'capotado' });
    expect(veiculoDoSimbolo('carro-lateral-direita')).toBeNull();
    expect(veiculoDoSimbolo('cama-superior')).toBeNull();
  });
  it('o lugar de quem dirige acompanha o giro do veículo', () => {
    const carro = { simbolo: 'carro-superior', x: 10, y: 20, giro: 0, largura: 2, altura: 4, espelhar: false };
    const reto = lugarDoMotorista(carro)!;
    expect(reto.onde.x).toBeLessThan(10);
    const virado = lugarDoMotorista({ ...carro, giro: 180 })!;
    expect(virado.onde.x).toBeCloseTo(20 - reto.onde.x, 9);
    expect(virado.giro).toBe(180);
    expect(lugarDoMotorista({ ...carro, simbolo: 'carro-capotado' })).toBeNull();
  });
});

describe('contorno de um caminho de SVG', () => {
  it('segue retas, caminhos relativos e fechamento', () => {
    const [q] = achatar('M0 0h10v5H0z');
    expect(q!.fechado).toBe(true);
    expect(q!.pontos).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }]);
  });
  it('arco e curva terminam onde devem, e a matriz vale para todos', () => {
    const [a] = achatar('M-1 0A1 1 0 0 1 1 0', [2, 0, 0, 2, 0, 0]);
    expect(a!.pontos.at(-1)).toMatchObject({ x: expect.closeTo(2, 9), y: expect.closeTo(0, 9) });
    for (const p of a!.pontos) expect(Math.hypot(p.x, p.y)).toBeCloseTo(2, 6);
    expect(Math.min(...a!.pontos.map((p) => p.y))).toBeLessThan(-1.9);
    expect(achatar('M0 0C0 1 1 1 1 0')[0]!.pontos.at(-1)).toEqual({ x: 1, y: 0 });
  });
  it('várias partes no mesmo caminho saem separadas', () => {
    expect(achatar('M0 0L1 0M5 5L6 5z')).toHaveLength(2);
  });
});
