import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lerRota } from '../../src/comum/rota.ts';
import { girarDesenho } from '../../src/dominio/croqui.ts';
import { combina, dadosPreenchidos, textoDaBusca } from '../../src/dominio/dados.ts';
import { metrosPorMm } from '../../src/dominio/escala.ts';
import { migrar } from '../../src/dominio/formato.ts';
import { distancia } from '../../src/dominio/geometria.ts';
import { ladoDaGrade, ladoDesenhado, naGrade } from '../../src/dominio/grade.ts';
import { esquemaCroqui, type Linha, type Referencia, type Texto, VERSAO_DO_FORMATO, type Vestigio, type Via } from '../../src/dominio/tipos.ts';
import { aferida, comodo, coordenadas, cota, croquiCom, parede, referencia, triangulacao, vestigio, via } from './apoio.ts';

const daFase2 = () => JSON.parse(readFileSync('testes/exemplos/croqui-da-fase-2.json', 'utf8'));

describe('croqui salvo na fase 2', () => {
  it('abre com tudo o que tinha, e o que é novo entra no padrão', () => {
    const antigo = daFase2();
    const lido = esquemaCroqui.parse(migrar(daFase2()));
    expect(lido.versao).toBe(VERSAO_DO_FORMATO);
    expect(lido.elementos).toHaveLength(antigo.elementos.length);
    for (const [i, e] of antigo.elementos.entries()) expect(lido.elementos[i]).toMatchObject(e);
    expect(lido.saida).toEqual({ ...antigo.saida, estilo: 'tecnico', grade: false, transparente: false });
    expect(lido.grade).toEqual({ mostrar: false, grudar: false, lado: null });
    expect(dadosPreenchidos(lido.dados)).toEqual([]);
    expect(lido.elementos.find((e) => e.tipo === 'via')).toMatchObject({ pavimento: 'asfalto' });
  });
  it('nenhum veículo antigo ganha etiqueta sozinho', () => {
    const lido = esquemaCroqui.parse(migrar(daFase2()));
    expect(lido.elementos.filter((e) => e.tipo === 'simbolo').every((e) => !('etiqueta' in e))).toBe(true);
  });
});

describe('girar o desenho inteiro', () => {
  const texto: Texto = { id: 't', tipo: 'texto', texto: 'Rua', x: 1, y: 1, giro: 0, tamanho: 'normal', negrito: false, cor: 'preto', travado: false };
  const c = croquiCom([
    ...comodo(),
    { ...cota('c', 0, 0, 4, 0, aferida(4)), a: { x: 0, y: 0, ancora: { id: 'norte', ponto: 'a' } } },
    referencia('A', 0, 0, { id: 'norte', ponto: 'a' }),
    referencia('B', 4, 0, { id: 'norte', ponto: 'b' }),
    { ...vestigio('v', 1, 1, 1), amarracao: triangulacao(1.41, 3.16) },
    { ...via('reta'), giro: 350 },
    texto,
    { ...texto, id: 't2', giro: 90 },
    { id: 'n', tipo: 'norte', x: 5, y: 1, giro: 10, travado: true },
  ]);
  it('nenhuma distância muda, e o norte gira junto', () => {
    const g = girarDesenho(c, 15)!;
    const pontos = (x: typeof c) => x.elementos.flatMap((e) => ('x' in e ? [{ x: e.x, y: e.y }] : e.tipo === 'parede' || e.tipo === 'cota' ? [e.a, e.b] : []));
    const [antes, depois] = [pontos(c), pontos(g)];
    for (let i = 1; i < antes.length; i++) expect(distancia(depois[i]!, depois[0]!)).toBeCloseTo(distancia(antes[i]!, antes[0]!), 9);
    expect(g.elementos.at(-1)).toMatchObject({ giro: 25 });
    expect((g.elementos.find((e) => e.id === 'via') as Via).giro).toBe(5);
    expect(g.elementos.find((e) => e.id === 'c')).toMatchObject({ medida: aferida(4) });
    expect((g.elementos.find((e) => e.id === 'v') as Vestigio).amarracao).toEqual(triangulacao(1.41, 3.16));
  });
  it('texto na horizontal continua na horizontal, e nenhum fica de cabeça para baixo', () => {
    const g = girarDesenho(c, 90)!;
    expect(g.elementos.find((e) => e.id === 't')).toMatchObject({ giro: 0 });
    expect(Math.abs((g.elementos.find((e) => e.id === 't2') as Texto).giro) % 180).toBeCloseTo(0, 9);
  });
  it('dar a volta inteira volta ao começo', () => {
    let g = c;
    for (let i = 0; i < 24; i++) g = girarDesenho(g, 15)!;
    const r = g.elementos.find((e) => e.id === 'ponto-B') as Referencia;
    expect([r.x, r.y]).toEqual([expect.closeTo(4, 9), expect.closeTo(0, 9)]);
  });
  it('não gira quando há vestígio medido pela horizontal da folha', () => {
    const solto = croquiCom([referencia('A', 0, 0), { ...vestigio('v', 1), amarracao: coordenadas(1, 1) }]);
    expect(girarDesenho(solto, 90)).toBeNull();
    const naParede = croquiCom([parede('norte', 0, 0, 4, 0), referencia('A', 0, 0, { id: 'norte', ponto: 'a' }), { ...vestigio('v', 1), amarracao: coordenadas(1, 1) }]);
    expect(girarDesenho(naParede, 90)).not.toBeNull();
  });
  it('linha gira ponto por ponto', () => {
    const pontos = [{ x: 0, y: 0 }, { x: 2, y: 0 }];
    const l: Linha = { id: 'l', tipo: 'linha', pontos, seta: 'nenhuma', estilo: 'muro', cor: 'preto', curva: false, livre: false, tracejada: false, espessura: 'media', travado: false };
    const g = girarDesenho(croquiCom([l]), 90)!.elementos[0] as Linha;
    expect(g.pontos[1]!.x - g.pontos[0]!.x).toBeCloseTo(0, 9);
    expect(Math.abs(g.pontos[1]!.y - g.pontos[0]!.y)).toBeCloseTo(2, 9);
  });
});

describe('quadriculado', () => {
  const folha = (largura: number) => croquiCom([], { folha: { x: 0, y: 0, largura, altura: largura } });
  it('escolhe um quadrado redondo que se enxerga na folha', () => {
    for (const largura of [3, 6.4, 40, 200, 1500]) {
      const c = folha(largura);
      expect(ladoDaGrade(c) / metrosPorMm(c.folha)).toBeGreaterThanOrEqual(6);
    }
    expect(ladoDaGrade(folha(6.4))).toBe(0.25);
  });
  it('obedece ao lado digitado, e só desenha linhas que dá para separar', () => {
    const c = { ...folha(200), grade: { mostrar: true, grudar: true, lado: 0.5 } };
    expect(ladoDaGrade(c)).toBe(0.5);
    expect(ladoDesenhado(c) / metrosPorMm(c.folha)).toBeGreaterThanOrEqual(2);
    expect(ladoDesenhado(c) % 0.5).toBeCloseTo(0, 9);
  });
  it('gruda no cruzamento mais perto, sem sobra de conta', () => {
    expect(naGrade({ x: 1.13, y: -0.38 }, 0.1)).toEqual({ x: 1.1, y: -0.4 });
    expect(naGrade({ x: 2.4, y: 2.6 }, 5)).toEqual({ x: 0, y: 5 });
  });
});

describe('busca e endereços', () => {
  it('acha sem acento, fora de ordem e pelos dados do caso', () => {
    expect(combina('Croqui 01: Colisão na BR', 'br colisao')).toBe(true);
    expect(combina('Croqui 01: Quarto', 'sala')).toBe(false);
    expect(combina('Croqui 01', '')).toBe(true);
    const dados = { ...croquiCom([]).dados, municipio: 'Cidade Exemplo', referencia: 'REF 1', perito: 'Fulano' };
    expect(combina(textoDaBusca('Croqui 01', dados), 'exemplo')).toBe(true);
    expect(dadosPreenchidos(dados).map((d) => d.nome)).toEqual(['Referência', 'Município', 'Perito']);
  });
  it('cada tela tem o seu endereço', () => {
    expect(lerRota('#/ajuda')).toEqual({ tela: 'ajuda' });
    expect(lerRota('#/croqui/abc/3d')).toEqual({ tela: 'vista3d', id: 'abc' });
    expect(lerRota('#/croqui/abc/outra')).toEqual({ tela: 'editor', id: 'abc' });
    expect(lerRota('#/nada')).toEqual({ tela: 'inicio' });
  });
});
