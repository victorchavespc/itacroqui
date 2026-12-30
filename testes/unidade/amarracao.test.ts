import { describe, expect, it } from 'vitest';
import { acompanhar, afastarNumero, presoPelaAmarracao } from '../../src/dominio/acompanhar.ts';
import { type Impossivel, lugaresPossiveis, ligacoes, porCoordenadas, porDistancias, proximaLetra, textoDaAmarracao } from '../../src/dominio/amarracao.ts';
import { duplicar, numerar, remover, tirarNumero } from '../../src/dominio/croqui.ts';
import { distancia, type Ponto } from '../../src/dominio/geometria.ts';
import { fontesInformadas, foraDoLugar, mostraAmarracao, motivosSemEscala } from '../../src/dominio/medidas.ts';
import { definirMedidaDaParede } from '../../src/dominio/croqui.ts';
import { centroDoMarcador, MARCADOR_MM } from '../../src/dominio/papel.ts';
import type { Amarracao, Croqui, Elemento, Parede, Vestigio } from '../../src/dominio/tipos.ts';
import { aferida, comodo, coordenadas, croquiCom, referencia, triangulacao, vestigio } from './apoio.ts';

const A = { x: 0, y: 0 };
const B = { x: 5, y: 0 };
const lista = (r: Ponto[] | Impossivel | null): Ponto[] => {
  expect(Array.isArray(r)).toBe(true);
  return r as Ponto[];
};

describe('triangulação', () => {
  it('dá os dois lugares, um de cada lado da linha dos pontos fixos', () => {
    // Triângulo 3, 4, 5: a conta se confere à mão.
    const lugares = lista(porDistancias(A, B, 3, 4));
    expect(lugares).toHaveLength(2);
    expect(lugares[0]!.x).toBeCloseTo(1.8, 12);
    expect(lugares[0]!.y).toBeCloseTo(-2.4, 12);
    expect(lugares[1]!.y).toBeCloseTo(2.4, 12);
  });

  it('as distâncias conferem com os pontos fixos em qualquer posição', () => {
    for (let i = 0; i < 200; i++) {
      const s = (n: number) => Math.sin(i * n) * 10;
      const [a, b, p] = [{ x: s(1.1), y: s(2.3) }, { x: s(3.7), y: s(0.9) }, { x: s(5.3), y: s(4.1) }];
      if (distancia(a, b) < 0.5) continue;
      const lugares = lista(porDistancias(a, b, distancia(a, p), distancia(b, p)));
      for (const l of lugares) {
        expect(distancia(l, a)).toBeCloseTo(distancia(p, a), 6);
        expect(distancia(l, b)).toBeCloseTo(distancia(p, b), 6);
      }
      expect(Math.min(...lugares.map((l) => distancia(l, p)))).toBeLessThan(1e-3);
    }
  });

  it('avisa quando as distâncias são impossíveis', () => {
    expect(porDistancias(A, B, 2, 2)).toEqual({ porque: 'curtas', falta: 1 });
    expect(porDistancias(A, B, 9, 1)).toEqual({ porque: 'longa', sobra: 3, qual: 0 });
    expect(porDistancias(A, B, 1, 9)).toEqual({ porque: 'longa', sobra: 3, qual: 1 });
    expect(porDistancias(A, A, 1, 1)).toEqual({ porque: 'mesmo-ponto' });
  });

  it('erro de trena em linha com os pontos fixos não é impossível', () => {
    const entre = lista(porDistancias(A, B, 1.99, 2.98));
    expect(entre).toHaveLength(1);
    expect(entre[0]!.x).toBeCloseTo(2, 1);
    const alem = lista(porDistancias(A, B, 7.03, 2));
    expect(alem).toHaveLength(1);
    expect(alem[0]!.x).toBeCloseTo(7.015, 9);
    expect(lista(porDistancias(A, B, 2, 3))).toEqual([{ x: 2, y: 0 }]);
  });
});

describe('coordenadas', () => {
  it('dá um lugar para cada lado da referência', () => {
    expect(porCoordenadas({ x: 1, y: 1 }, 0, 2, 3)).toEqual([{ x: 3, y: 4 }, { x: -1, y: 4 }, { x: 3, y: -2 }, { x: -1, y: -2 }]);
    expect(porCoordenadas(A, 0, 2, 0)).toHaveLength(2);
    expect(porCoordenadas(A, 0, 0, 0)).toHaveLength(1);
  });
  it('acompanha a direção da parede em que está o ponto fixo', () => {
    const elementos: Elemento[] = [...comodo(), referencia('A', 4, 0, { id: 'leste', ponto: 'a' })];
    const [p] = lista(lugaresPossiveis(elementos, coordenadas(1, 0.5)));
    // A parede leste desce: x é medido para baixo, e y para o lado.
    expect(p!.y).toBeCloseTo(1, 12);
    expect(p!.x).toBeCloseTo(3.5, 12);
  });
});

const medido = (): Parede[] => comodo().map((w) => (w.id === 'norte' ? { ...w, medida: aferida(4) } : w.id === 'leste' ? { ...w, medida: aferida(3) } : w));
const amarrado = (amarracao: Amarracao, mudar: Partial<Croqui> = {}, mais: Partial<Vestigio> = {}): Croqui =>
  croquiCom(
    [
      ...medido(),
      referencia('A', 0, 0, { id: 'norte', ponto: 'a' }),
      referencia('B', 4, 0, { id: 'norte', ponto: 'b' }),
      { ...vestigio('v', 1, 0.3, 0.3), amarracao, ...mais },
    ],
    { emEscala: true, ...mudar },
  );
const v = (c: Croqui) => c.elementos.find((e) => e.id === 'v') as Vestigio;

describe('o marcador vai sozinho para o lugar', () => {
  it('em croqui com escala', () => {
    const c = acompanhar(amarrado(triangulacao(2.5, 2.5, 1)));
    expect(v(c).x).toBeCloseTo(2, 12);
    expect(v(c).y).toBeCloseTo(1.5, 12);
    expect(presoPelaAmarracao(c, v(c))).toBe(true);
    expect(motivosSemEscala(c)).toEqual([]);
    for (const l of ligacoes(c.elementos, v(c))) expect(distancia(l.de, l.ate)).toBeCloseTo(l.medida.valor, 12);
  });

  it('e acompanha quando a parede dos pontos fixos muda', () => {
    const c = acompanhar(definirMedidaDaParede(acompanhar(amarrado(triangulacao(2.5, 2.5, 1))), 'norte', aferida(4.8)));
    expect(v(c).x).toBeCloseTo(2.4, 12);
    expect(v(c).y).toBeCloseTo(0.7, 12);
  });

  it('sem escala fica onde o Perito pôs, e os números não mudam', () => {
    const c = acompanhar(amarrado(triangulacao(2.5, 2.5, 1), { emEscala: false }));
    expect(v(c)).toMatchObject({ x: 0.3, y: 0.3 });
    expect(presoPelaAmarracao(c, v(c))).toBe(false);
    expect(textoDaAmarracao(c.elementos, v(c))).toBe('2,50\u00a0m de A e 2,50\u00a0m de B');
  });

  it('enquanto o lugar não é escolhido, não há barra de escala', () => {
    const c = acompanhar(amarrado(triangulacao(2.5, 2.5, null)));
    expect(v(c)).toMatchObject({ x: 0.3, y: 0.3 });
    expect(foraDoLugar(c).map((x) => x.id)).toEqual(['v']);
    expect(motivosSemEscala(c)).toEqual(['amarracao']);
  });

  it('distâncias impossíveis tiram a barra de escala e deixam o marcador onde está', () => {
    const c = acompanhar(amarrado(triangulacao(1, 1, 0)));
    expect(v(c)).toMatchObject({ x: 0.3, y: 0.3 });
    expect(motivosSemEscala(c)).toEqual(['amarracao']);
  });

  it('pelo canto do objeto, quem fica no lugar é o canto', () => {
    const c = acompanhar(amarrado(triangulacao(2.5, 2.5, 1, { ponto: 'no' }), {}, { medir: 'cantos', largura: 1, altura: 2 }));
    expect(v(c)).toMatchObject({ x: 2.5, y: 2.5 });
    expect(textoDaAmarracao(c.elementos, v(c))).toBe('Canto dianteiro esquerdo: 2,50\u00a0m de A e 2,50\u00a0m de B');
  });
});

describe('texto da amarração', () => {
  it('coordenadas dizem para onde cada uma foi medida', () => {
    const c = acompanhar(amarrado(coordenadas(1.2, 0.8, 0)));
    expect(textoDaAmarracao(c.elementos, v(c))).toBe('A partir de A, 1,20\u00a0m ao longo da parede e 0,80\u00a0m perpendicular a ela');
  });
  it('a ponta de uma marca é dita pelo lado da folha, e não como início ou fim', () => {
    const marca = { medir: 'pontas', largura: 0.2, altura: 3, giro: 90 } as const;
    const c = acompanhar(amarrado(triangulacao(2.5, 2.5, 1, { ponto: 'n' }), {}, marca));
    expect(textoDaAmarracao(c.elementos, v(c))).toMatch(/^Ponta direita: /);
    expect(v(c).x).toBeCloseTo(0.5, 12);
  });
  it('a fonte da medida informada vai para a nota', () => {
    const am = triangulacao(2.5, 2.5, 1, { medidas: [{ tipo: 'informada', valor: 2.5, casas: 2, fonte: 'boletim' }, { tipo: 'aferida', valor: 2.5, casas: 2 }] });
    expect(fontesInformadas(acompanhar(amarrado(am)))).toEqual(['boletim']);
  });
  it('fora do lugar, as linhas não são desenhadas: o número não valeria para elas', () => {
    const c = acompanhar(amarrado(triangulacao(1, 1, 0)));
    expect(mostraAmarracao(c, v(c))).toBe(false);
  });
});

describe('copiar, apagar e numerar', () => {
  it('a cópia vem sem amarração: ninguém mediu a cópia', () => {
    const { croqui, novos } = duplicar(amarrado(triangulacao(2.5, 2.5, 1)), ['v'], { x: 1, y: 1 });
    expect(croqui.elementos.find((e) => e.id === novos[0])).not.toHaveProperty('amarracao');
  });
  it('sem o ponto fixo não há amarração', () => {
    expect(v(remover(amarrado(triangulacao(2.5, 2.5, 1)), ['ponto-A']))).not.toHaveProperty('amarracao');
  });
  it('a cópia do ponto fixo ganha outra letra', () => {
    expect(proximaLetra([referencia('A', 0, 0), referencia('C', 0, 0)])).toBe('B');
    const { croqui } = duplicar(amarrado(triangulacao(2.5, 2.5, 1)), ['ponto-A', 'ponto-B'], { x: 1, y: 1 });
    expect(croqui.elementos.flatMap((e) => (e.tipo === 'referencia' ? [e.letra] : []))).toEqual(['A', 'B', 'C', 'D']);
  });
  it('um veículo pode ganhar número e voltar a ser objeto', () => {
    const carro: Elemento = { id: 'carro', tipo: 'simbolo', simbolo: 'carro', x: 1, y: 2, giro: 30, largura: 1.7, altura: 4, espelhar: false, travado: false };
    const c = croquiCom([vestigio('x', 1), carro]);
    const com = numerar(c, 'carro', { descricao: 'Carro', medir: 'cantos', marcadorMm: { dx: 1, dy: 0 } });
    expect(com.elementos[1]).toMatchObject({ tipo: 'vestigio', numero: 2, descricao: 'Carro', giro: 30, medir: 'cantos' });
    expect(tirarNumero(com, 'carro').elementos[1]).toEqual(carro);
  });
});

describe('número do vestígio amarrado', () => {
  const perto = (c: Croqui) => {
    const vs = c.elementos.filter((e) => e.tipo === 'vestigio');
    return distancia(centroDoMarcador(vs[0]!, 0.1), centroDoMarcador(vs[1]!, 0.1)) / 0.1;
  };
  it('sai de cima do número do vizinho e só ele se mexe', () => {
    const c = croquiCom([vestigio('a', 1, 0, 0), vestigio('b', 2, 0.2, 0.1)]);
    expect(perto(c)).toBeLessThan(2 * MARCADOR_MM);
    const novo = afastarNumero(c, 'b', 0.1);
    expect(perto(novo)).toBeGreaterThanOrEqual(2 * MARCADOR_MM);
    expect(novo.elementos[0]).toBe(c.elementos[0]);
    expect(novo.elementos[1]).toMatchObject({ x: 0.2, y: 0.1 });
  });
  it('com espaço, fica como o Perito deixou', () => {
    const c = croquiCom([vestigio('a', 1, 0, 0), vestigio('b', 2, 5, 5)]);
    expect(afastarNumero(c, 'b', 0.1)).toBe(c);
  });
});
