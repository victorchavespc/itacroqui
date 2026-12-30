import { describe, expect, it } from 'vitest';
import { ajustarAoDesenho, arrumar, duplicar, numerar } from '../../src/dominio/croqui.ts';
import { descreverObjeto, etiquetados, novaEtiqueta, proximaEtiqueta } from '../../src/dominio/etiquetas.ts';
import { metrosPorMm } from '../../src/dominio/escala.ts';
import type { SimboloNoCroqui, Vestigio } from '../../src/dominio/tipos.ts';
import { ambiente, croquiCom } from './apoio.ts';

const objeto = (id: string, texto?: string, mais: Partial<SimboloNoCroqui> = {}): SimboloNoCroqui => ({
  id,
  tipo: 'simbolo',
  simbolo: 'carro-superior',
  x: 0,
  y: 0,
  giro: 0,
  largura: 1.8,
  altura: 4.4,
  espelhar: false,
  travado: false,
  ...(texto ? { etiqueta: { texto, descricao: '', dx: 0, dy: 0 } } : {}),
  ...mais,
});
const textos = (c: { elementos: unknown[] }) => (c.elementos as SimboloNoCroqui[]).map((e) => e.etiqueta?.texto);

describe('etiquetas', () => {
  it('usa o menor número livre, sem mudar as que existem', () => {
    expect(proximaEtiqueta([], 'V')).toBe('V1');
    expect(proximaEtiqueta([objeto('a', 'V1'), objeto('b', 'V3'), objeto('c', 'v2')], 'V')).toBe('V4');
    expect(proximaEtiqueta([objeto('b', 'V2')], 'V')).toBe('V1');
  });
  it('saem na legenda em ordem: V2 antes de V10', () => {
    const c = croquiCom([objeto('a', 'V10'), objeto('b', 'V2'), objeto('c'), objeto('d', 'V1')]);
    expect(etiquetados(c).map((e) => e.etiqueta.texto)).toEqual(['V1', 'V2', 'V10']);
    c.camadas = { ...c.camadas, objetos: { ...c.camadas.objetos, visivel: false } };
    expect(etiquetados(c)).toEqual([]);
  });
  it('a descrição junta só o que o Perito escolheu', () => {
    expect(descreverObjeto({ nome: 'Hatch' }, undefined)).toBe('Hatch');
    expect(descreverObjeto({ nome: 'Hatch, tombado sobre o lado direito' }, 'azul')).toBe('Hatch na cor azul, tombado sobre o lado direito');
    expect(descreverObjeto(undefined, undefined)).toBe('Objeto');
  });
  it('fica em cima do carro e ao lado da moto', () => {
    expect(novaEtiqueta(objeto('a'), 'V1', ambiente(0.05))).toMatchObject({ dx: 0, dy: 0 });
    const moto = objeto('m', undefined, { largura: 0.8, altura: 2.1 });
    expect(novaEtiqueta(moto, 'V1', ambiente(0.01)).dx).toBeGreaterThan(0);
  });
  it('a cópia ganha a próxima etiqueta, e o objeto numerado perde a dele', () => {
    const c = croquiCom([objeto('a', 'V1'), objeto('b', 'V2')]);
    expect(textos(duplicar(c, ['a', 'b'], { x: 1, y: 1 }).croqui)).toEqual(['V1', 'V2', 'V3', 'V4']);
    const n = numerar(c, 'a', { descricao: 'x', medir: 'centro', marcadorMm: { dx: 0, dy: 0 } }).elementos[0] as Vestigio;
    expect(n.tipo).toBe('vestigio');
    expect(n).not.toHaveProperty('etiqueta');
  });
  it('quando a folha cresce ou encolhe, continua à mesma distância do veículo', () => {
    const c = croquiCom([]);
    const mm = metrosPorMm(c.folha);
    const moto = objeto('m', undefined, { x: 3, y: 2, giro: 30, largura: 0.8, altura: 2.1 });
    const com = { ...moto, etiqueta: novaEtiqueta(moto, 'V1', ambiente(mm)) };
    /** Do centro da etiqueta até a moto, em milímetros de papel, na horizontal. */
    const folga = (x: ReturnType<typeof arrumar>) => {
      const e = x.elementos.find((o) => o.id === 'm') as SimboloNoCroqui;
      return e.etiqueta!.dx - 0.4 / Math.cos(Math.PI / 6) / metrosPorMm(x.folha);
    };
    const antes = folga({ ...c, elementos: [com] });
    const longe = objeto('longe', undefined, { x: 45, y: 20 });
    const grande = arrumar({ ...c, elementos: [com, longe] }, ambiente());
    expect(metrosPorMm(grande.folha)).toBeGreaterThan(5 * mm);
    expect(folga(grande)).toBeCloseTo(antes, 6);
    const justa = ajustarAoDesenho({ ...grande, elementos: grande.elementos.slice(0, 1) }, ambiente());
    expect(metrosPorMm(justa.folha)).toBeLessThan(metrosPorMm(grande.folha));
    expect(folga(justa)).toBeCloseTo(antes, 6);
  });
  it('a etiqueta no meio, ou por cima do objeto, não sai do lugar', () => {
    const c = croquiCom([objeto('a', 'V1'), objeto('b', 'V2', { etiqueta: { texto: 'V2', descricao: '', dx: 3, dy: 4 } }), objeto('longe', undefined, { x: 45, y: 20 })]);
    const g = arrumar(c, ambiente());
    expect((g.elementos[0] as SimboloNoCroqui).etiqueta).toMatchObject({ dx: 0, dy: 0 });
    expect((g.elementos[1] as SimboloNoCroqui).etiqueta).toMatchObject({ dx: 3, dy: 4 });
  });
});
