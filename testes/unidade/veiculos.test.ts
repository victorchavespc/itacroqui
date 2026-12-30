import { describe, expect, it } from 'vitest';
import { acharSimbolo, veiculos } from '../../src/biblioteca/biblioteca.ts';
import { distancia } from '../../src/dominio/geometria.ts';
import { doTipo } from '../../src/dominio/tipos.ts';
import { medidasDasVistas, montarVeiculo, VISTAS } from '../../src/dominio/veiculos.ts';
import { aferida } from './apoio.ts';

const MEDIDAS = { comprimento: aferida(4.02), largura: aferida(1.74), altura: aferida(1.5) };
const carro = { id: 'carro' };

describe('vistas do veículo', () => {
  it('os cinco veículos têm as cinco vistas', () => {
    expect(veiculos.map((v) => v.id)).toEqual(['carro', 'moto', 'caminhao', 'onibus', 'bicicleta']);
  });

  it('cada vista só pede as medidas que aparecem nela', () => {
    expect(medidasDasVistas(['superior'])).toEqual(['comprimento', 'largura']);
    expect(medidasDasVistas(['frente'])).toEqual(['largura', 'altura']);
    expect(medidasDasVistas(VISTAS)).toEqual(['comprimento', 'largura', 'altura']);
  });

  it('as medidas digitadas viram cotas que batem com o desenho', () => {
    const e = montarVeiculo(carro, VISTAS, MEDIDAS, acharSimbolo);
    const cotas = doTipo(e, 'cota');
    expect(cotas.map((c) => c.medida)).toEqual([MEDIDAS.comprimento, MEDIDAS.largura, MEDIDAS.altura]);
    for (const c of cotas) expect(distancia(c.a, c.b)).toBeCloseTo(c.medida.tipo === 'calculada' ? 0 : c.medida.valor, 9);
  });

  it('sem medidas não há cota', () => {
    expect(doTipo(montarVeiculo(carro, VISTAS, {}, acharSimbolo), 'cota')).toEqual([]);
  });

  it.each(veiculos.map((v) => v.id))('%s: as vistas não se sobrepõem', (id) => {
    for (const vistas of [VISTAS, ['frente', 'traseira'], ['superior', 'frente', 'traseira'], ['lateral-esquerda', 'traseira']] as const) {
      const s = doTipo(montarVeiculo({ id }, vistas, {}, acharSimbolo), 'simbolo');
      expect(s).toHaveLength(vistas.length);
      s.forEach((a, i) =>
        s.slice(i + 1).forEach((b) => {
          const separados = Math.abs(a.x - b.x) >= (a.largura + b.largura) / 2 || Math.abs(a.y - b.y) >= (a.altura + b.altura) / 2;
          expect(separados, `${a.simbolo} e ${b.simbolo}`).toBe(true);
        }),
      );
    }
  });
});
