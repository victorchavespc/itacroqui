import { describe, expect, it } from 'vitest';
import { type Base, esquemaBase, montarComodo } from '../../src/dominio/bases.ts';
import { ajustarAoDesenho, arrumar, conteudoDoComodo, duplicar, girarElementos, mover, remover } from '../../src/dominio/croqui.ts';
import { caixaDoConteudo } from '../../src/dominio/caixas.ts';
import { MARGEM_MM, metrosPorMm } from '../../src/dominio/escala.ts';
import { medidaNoDesenho, temEscala } from '../../src/dominio/medidas.ts';
import { pontoNaParede } from '../../src/dominio/paredes.ts';
import { doTipo, type Parede } from '../../src/dominio/tipos.ts';
import { aferida, ambiente, comodo, croquiCom, vestigio } from './apoio.ts';

const quarto: Base = esquemaBase.parse({
  id: 'quarto',
  nome: 'Quarto',
  titulo: 'Planta baixa do quarto',
  largura: 3,
  comprimento: 3.5,
  aberturas: [
    { simbolo: 'porta', parede: 'sul', pos: 0.25, largura: 0.8 },
    { simbolo: 'janela', parede: 'norte', pos: 0.5, largura: 1.2 },
  ],
  moveis: [{ simbolo: 'cama', parede: 'oeste', pos: 0 }],
});
const tamanho = (id: string) => ({ porta: { largura: 0.8, altura: 0.15 }, janela: { largura: 1.2, altura: 0.15 }, cama: { largura: 1.4, altura: 1.9 } })[id];

describe('cômodo pronto', () => {
  it('com as medidas digitadas nasce em escala e com a medida interna exata', () => {
    const elementos = montarComodo(quarto, { largura: 4.2, comprimento: 3.1, origem: { largura: aferida(4.2), comprimento: aferida(3.1) } }, { tamanho });
    const [norte, leste, sul, oeste] = doTipo(elementos, 'parede') as [Parede, Parede, Parede, Parede];
    expect(medidaNoDesenho(norte)).toBeCloseTo(4.2, 12);
    expect(medidaNoDesenho(oeste)).toBeCloseTo(3.1, 12);
    expect(temEscala(croquiCom(elementos, { emEscala: true }))).toBe(true);
    // Só foram medidas duas paredes: as opostas não viram aferidas.
    expect([leste, sul].map((w) => w.medida.tipo)).toEqual(['calculada', 'calculada']);
  });

  it('sem medidas, não há número nenhum e não há escala', () => {
    const elementos = montarComodo(quarto, { largura: 3, comprimento: 3.5, origem: null }, { tamanho });
    expect(doTipo(elementos, 'parede').every((w) => w.medida.tipo === 'calculada' && !w.mostrarMedida)).toBe(true);
    expect(temEscala(croquiCom(elementos, { emEscala: true }))).toBe(false);
  });

  it('põe a porta no lugar pedido mesmo em parede desenhada ao contrário', () => {
    const elementos = montarComodo(quarto, { largura: 4, comprimento: 3, origem: null }, { tamanho });
    const porta = doTipo(elementos, 'abertura')[0]!;
    const w = doTipo(elementos, 'parede').find((p) => p.id === porta.parede)!;
    expect(pontoNaParede(w, porta.posicao).x).toBeCloseTo(1, 9);
  });

  it('móveis só entram se pedidos e ficam encostados', () => {
    expect(doTipo(montarComodo(quarto, { largura: 4, comprimento: 3, origem: null }, { tamanho }), 'simbolo')).toEqual([]);
    const [cama] = doTipo(montarComodo(quarto, { largura: 4, comprimento: 3, origem: null }, { tamanho, comMoveis: true }), 'simbolo');
    expect(cama).toMatchObject({ giro: 270, x: 0.95, y: 0.7 });
  });
});

describe('operações', () => {
  it('apagar a parede apaga as portas dela', () => {
    const elementos = montarComodo(quarto, { largura: 4, comprimento: 3, origem: null }, { tamanho });
    const c = croquiCom(elementos);
    const sul = doTipo(elementos, 'parede')[2]!;
    expect(doTipo(remover(c, [sul.id]).elementos, 'abertura')).toHaveLength(1);
  });

  it('o elemento travado não anda', () => {
    const c = croquiCom([{ ...vestigio('v', 1), travado: true }]);
    expect(mover(c, ['v'], { x: 1, y: 1 }).croqui.elementos[0]).toMatchObject({ x: 1, y: 1 });
  });

  it('o cômodo leva o que está dentro', () => {
    const c = croquiCom([...comodo(), vestigio('dentro', 1, 1, 1), vestigio('fora', 2, 8, 8)]);
    const ids = conteudoDoComodo(c, 'norte');
    expect(ids).toContain('dentro');
    expect(ids).not.toContain('fora');
    const { croqui, impedidas } = mover(c, ids, { x: 2, y: 0 });
    expect(impedidas).toEqual([]);
    expect(croqui.elementos.find((e) => e.id === 'dentro')).toMatchObject({ x: 3, y: 1 });
  });

  it('girar o cômodo mantém as medidas', () => {
    const c = croquiCom(comodo());
    const g = girarElementos(c, ['norte', 'leste', 'sul', 'oeste'], 90, ambiente());
    for (const [i, w] of doTipo(g.elementos, 'parede').entries()) expect(medidaNoDesenho(w)).toBeCloseTo(medidaNoDesenho(comodo()[i]!), 9);
  });

  it('duplicar o cômodo leva as portas para as paredes novas', () => {
    const elementos = montarComodo(quarto, { largura: 4, comprimento: 3, origem: null }, { tamanho });
    const { croqui } = duplicar(croquiCom(elementos), doTipo(elementos, 'parede').map((w) => w.id), { x: 6, y: 0 });
    const paredes = new Set(doTipo(croqui.elementos, 'parede').map((w) => w.id));
    expect(paredes.size).toBe(8);
    expect(doTipo(croqui.elementos, 'abertura').every((a) => paredes.has(a.parede))).toBe(true);
    expect(new Set(croqui.elementos.map((e) => e.id)).size).toBe(croqui.elementos.length);
  });
});

describe('folha do croqui', () => {
  const { mm: _, ...amb } = ambiente();
  it('cresce quando algo sai da margem e tudo fica dentro dela', () => {
    const c = arrumar(croquiCom([...comodo(9, 7), vestigio('v', 1, 12, 3)]), amb);
    const mm = metrosPorMm(c.folha);
    const caixa = caixaDoConteudo(c, { ...amb, mm })!;
    expect(caixa.x - c.folha.x).toBeGreaterThan((MARGEM_MM - 0.1) * mm);
    expect(c.folha.x + c.folha.largura - caixa.x - caixa.largura).toBeGreaterThan((MARGEM_MM - 0.1) * mm);
    expect(arrumar(c, amb).folha).toEqual(c.folha);
  });
  it('fica justa ao exportar, sem ficar mudando a cada vez', () => {
    const c = ajustarAoDesenho(croquiCom(comodo()), amb);
    expect(c.folha.largura).toBeLessThan(6.4);
    expect(ajustarAoDesenho(c, amb)).toBe(c);
  });
});
