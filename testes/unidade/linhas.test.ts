import { describe, expect, it } from 'vitest';
import { distancia, type Ponto } from '../../src/dominio/geometria.ts';
import { aoLongo, caminhoDaLinha, comCurva, comMaisUmPonto, comMenosUmPonto, curvaPelosPontos, larguraDaLinha, paralela, trocarLinha } from '../../src/dominio/linhas.ts';
import { ESTILOS_DE_LINHA, type Cota, type Linha } from '../../src/dominio/tipos.ts';
import { aferida, cota, croquiCom, referencia } from './apoio.ts';

const linha = (pontos: Ponto[], mais: Partial<Linha> = {}): Linha => ({
  id: 'l',
  tipo: 'linha',
  pontos,
  seta: 'nenhuma',
  estilo: 'traco',
  curva: false,
  livre: false,
  cor: 'preto',
  tracejada: false,
  espessura: 'media',
  travado: false,
  ...mais,
});
const L = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 5 },
];
const comprimento = (c: readonly Ponto[]) => c.slice(1).reduce((t, p, i) => t + distancia(c[i]!, p), 0);

describe('curva pelos pontos', () => {
  it('passa por todos os pontos marcados, sem sair das pontas', () => {
    const c = curvaPelosPontos(L);
    expect(c[0]).toEqual(L[0]);
    expect(c.at(-1)).toEqual(L[2]);
    for (const p of L) expect(Math.min(...c.map((q) => distancia(p, q)))).toBeCloseTo(0, 9);
  });
  it('não faz laço nem inventa ponto longe do caminho', () => {
    const c = curvaPelosPontos(L);
    expect(comprimento(c)).toBeGreaterThan(distancia(L[0]!, L[2]!));
    expect(comprimento(c)).toBeLessThan(17);
    for (const p of c) expect(p.x).toBeLessThan(12);
  });
  it('dois pontos iguais seguidos não quebram a conta', () => {
    const c = curvaPelosPontos([L[0]!, L[1]!, { ...L[1]! }, L[2]!]);
    expect(c.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
  it('linha reta e mão livre ficam como foram desenhadas', () => {
    expect(caminhoDaLinha(linha(L))).toBe(L);
    expect(caminhoDaLinha(linha(L, { curva: true, livre: true }))).toBe(L);
    expect(caminhoDaLinha(linha(L, { curva: true })).length).toBeGreaterThan(10);
  });
});

describe('dobrar a linha', () => {
  it('virar curva ganha um ponto no meio e não mexe nas pontas', () => {
    const c = comCurva(linha(L.slice(0, 2)), true);
    expect(c.pontos).toHaveLength(3);
    expect([c.pontos[0], c.pontos[2]]).toEqual(L.slice(0, 2));
    expect(c.pontos[1]!.x).toBeCloseTo(5, 9);
    expect(comCurva(linha(L), true).pontos).toBe(L);
  });
  it('o ponto novo entra no trecho mais comprido', () => {
    expect(comMaisUmPonto(linha(L)).pontos).toEqual([L[0], { x: 5, y: 0 }, L[1], L[2]]);
    const curva = comMaisUmPonto(linha(L, { curva: true }));
    expect(curva.pontos).toHaveLength(4);
    expect(curva.pontos[0]).toEqual(L[0]);
  });
  it('tirar ponto para em dois', () => {
    expect(comMenosUmPonto(linha(L)).pontos).toEqual([L[0], L[2]]);
    expect(comMenosUmPonto(linha(L.slice(0, 2))).pontos).toHaveLength(2);
  });
  it('a medida presa a um ponto continua no mesmo lugar quando a ordem muda', () => {
    const presa: Cota = { ...cota('c', 10, 0, 10, 5, aferida(5)), a: { ...L[1]!, ancora: { id: 'l', ponto: 'p1' } }, b: { ...L[2]!, ancora: { id: 'l', ponto: 'p2' } } };
    const fixo = referencia('A', 10, 0, { id: 'l', ponto: 'p1' });
    const c = trocarLinha(croquiCom([linha(L), presa, fixo]), 'l', comMaisUmPonto);
    const nova = c.elementos[1] as Cota;
    expect([nova.a.ancora?.ponto, nova.b.ancora?.ponto]).toEqual(['p2', 'p3']);
    expect(nova.medida).toEqual(aferida(5));
    expect(c.elementos[2]).toMatchObject({ ancora: { ponto: 'p2' }, x: 10, y: 0 });
  });
  it('se o ponto saiu, a medida fica onde estava, solta', () => {
    const presa: Cota = { ...cota('c', 0, 0, 10, 0), b: { ...L[1]!, ancora: { id: 'l', ponto: 'p1' } } };
    const c = trocarLinha(croquiCom([linha(L), presa]), 'l', comMenosUmPonto);
    expect((c.elementos[1] as Cota).b).toEqual(L[1]);
  });
});

describe('desenho ao longo do caminho', () => {
  it('reparte por igual e termina nas pontas', () => {
    const marcas = aoLongo(L, 2);
    expect(marcas[0]!.ponto).toEqual(L[0]);
    expect(distancia(marcas.at(-1)!.ponto, L[2]!)).toBeCloseTo(0, 9);
    expect(marcas).toHaveLength(9);
    expect(marcas.at(-1)!.direcao).toEqual({ x: 0, y: 1 });
    expect(aoLongo([L[0]!, L[0]!], 2)).toEqual([]);
  });
  it('a paralela mantém a distância nos trechos retos', () => {
    const p = paralela(L, 1);
    expect(Math.abs(p[0]!.y)).toBeCloseTo(1, 9);
    expect(Math.abs(p[1]!.x - 10)).toBeCloseTo(1, 9);
    expect(Math.abs(p[1]!.y)).toBeCloseTo(1, 9);
  });
  it('toda linha do local tem largura real, e nenhuma some na folha', () => {
    for (const estilo of ESTILOS_DE_LINHA) {
      expect(larguraDaLinha({ estilo, espessura: 'media' }, 0.4)).toBeGreaterThan(0);
      if (estilo !== 'traco') expect(larguraDaLinha({ estilo, espessura: 'media' }, 0.001)).toBe(larguraDaLinha({ estilo, espessura: 'fina' }, 0.001));
    }
    expect(larguraDaLinha({ estilo: 'muro', espessura: 'media' }, 0.01)).toBe(0.15);
  });
});
