import { describe, expect, it } from 'vitest';
import { ajustarDesenhoACota, criarCroqui, definirMedidaDaParede, trocar } from '../../src/dominio/croqui.ts';
import {
  confere,
  divergencias,
  fontesInformadas,
  medidaNoDesenho,
  motivosSemEscala,
  notasDasMedidas,
  paredesPorMedir,
  temEscala,
  textoDaMedida,
} from '../../src/dominio/medidas.ts';
import { type Cota, esquemaCroqui, esquemaMedida, type Medida, type Parede } from '../../src/dominio/tipos.ts';
import { aferida, aoLado, calculada, comodo, cota, croquiCom, informada, parede, vestigio } from './apoio.ts';

const comLargura = (medida: Medida = aferida(4)) => comodo().map((w) => (w.id === 'norte' ? { ...w, medida, mostrarMedida: true } : w));
/** Largura e comprimento digitados. */
const medido = (largura: Medida = aferida(4)) => comLargura(largura).map((w) => (w.id === 'oeste' ? { ...w, medida: aferida(3), mostrarMedida: true } : w));

describe('calculada nunca passa por aferida', () => {
  it('não existe lugar no arquivo para gravar o valor calculado', () => {
    expect(esquemaMedida.parse({ tipo: 'calculada', valor: 3.2, casas: 2 })).toEqual({ tipo: 'calculada' });
  });

  it('sai com ≈ e marcada como calculada', () => {
    expect(textoDaMedida(calculada, 3.204, true, [], 0.04)).toEqual({ texto: '≈3,20\u00a0m', calculada: true });
    expect(textoDaMedida(aferida(3.2), 9, true, [], 0.04)).toEqual({ texto: '3,20\u00a0m', calculada: false });
  });

  it('não aparece num croqui sem escala', () => {
    expect(textoDaMedida(calculada, 3.2, false, [], 0.04)).toBeNull();
  });

  it('o número digitado aparece como foi digitado, mesmo que o desenho seja outro', () => {
    expect(textoDaMedida(aferida(3.755, 3), 4.1, false, [], 0.04)!.texto).toBe('3,755\u00a0m');
  });

  it('informada leva asterisco e a fonte vai para a nota', () => {
    const c = croquiCom([
      ...medido(informada(4, 'planta do imóvel')),
      cota('c1', 0, 0, 0, 3, informada(3, 'manual')),
      cota('c2', 0, 0, 4, 0, informada(4, 'planta do imóvel')),
    ], { emEscala: true });
    const fontes = fontesInformadas(c);
    expect(fontes).toEqual(['planta do imóvel', 'manual']);
    expect(textoDaMedida(informada(4, 'planta do imóvel'), 4, true, fontes, 0.04)!.texto).toBe('4,00\u00a0m*');
    expect(textoDaMedida(informada(3, 'manual'), 3, true, fontes, 0.04)!.texto).toBe('3,00\u00a0m**');
    expect(notasDasMedidas(c)).toEqual([
      '* informada, não aferida no local: planta do imóvel',
      '** informada, não aferida no local: manual',
    ]);
  });

  it('informada sem fonte é recusada', () => {
    expect(esquemaMedida.safeParse({ tipo: 'informada', valor: 3, casas: 2, fonte: '  ' }).success).toBe(false);
  });

  it('a nota de medida calculada só entra quando há uma na imagem', () => {
    const nota = '≈ calculada pelo desenho, não aferida no local';
    expect(notasDasMedidas(croquiCom([...medido(), cota('c', 0, 0, 1, 1)], { emEscala: true }))).toEqual([nota]);
    expect(notasDasMedidas(croquiCom([...medido(), cota('c', 0, 0, 1, 1)]))).toEqual([]);
    expect(notasDasMedidas(croquiCom(medido(), { emEscala: true }))).toEqual([]);
  });
});

describe('quando existe escala', () => {
  it('croqui novo não tem escala', () => {
    expect(temEscala(criarCroqui('interno', 'x'))).toBe(false);
  });

  it('precisa da medida digitada nas duas direções do cômodo', () => {
    expect(motivosSemEscala(croquiCom(comodo(), { emEscala: true }))).toEqual(['sem-medida']);
    expect(motivosSemEscala(croquiCom(comLargura(), { emEscala: true }))).toEqual(['sem-medida']);
    expect(temEscala(croquiCom(medido(), { emEscala: true }))).toBe(true);
  });

  it('aponta qual parede falta medir', () => {
    expect(paredesPorMedir(croquiCom(comodo())).map((w) => w.id)).toEqual(['norte', 'leste']);
    expect(paredesPorMedir(croquiCom(comLargura())).map((w) => w.id)).toEqual(['leste']);
    expect(paredesPorMedir(croquiCom(medido()))).toEqual([]);
  });

  it('cômodo sem medida própria não pega carona na medida de outro', () => {
    const outro = comodo().map((w) => ({ ...w, id: `b-${w.id}`, a: { x: w.a.x + 9, y: w.a.y }, b: { x: w.b.x + 9, y: w.b.y } }));
    expect(motivosSemEscala(croquiCom([...medido(), ...outro], { emEscala: true }))).toEqual(['sem-medida']);
    const doVestigio: Cota = { ...cota('c', 0, 1, 1, 1, aferida(1)), a: { x: 0, y: 1, ancora: { id: 'oeste', ponto: 'pe' } }, b: { x: 1, y: 1, ancora: { id: 'v', ponto: 'c' } } };
    expect(motivosSemEscala(croquiCom([...comodo(), vestigio('v', 1), doVestigio], { emEscala: true }))).toEqual(['sem-medida']);
    const entreParedes: Cota = { ...cota('c', 0, 1, 4, 1, aferida(4)), a: { x: 0, y: 1, ancora: { id: 'oeste', ponto: 'pe' } }, b: { x: 4, y: 1, ancora: { id: 'leste', ponto: 'pe' } } };
    const soOeste = comodo().map((w) => (w.id === 'oeste' ? { ...w, medida: aferida(3) } : w));
    expect(temEscala(croquiCom([...soOeste, entreParedes], { emEscala: true }))).toBe(true);
  });

  it('nem quando está encostado no cômodo medido', () => {
    const sem = croquiCom([...medido(), ...aoLado(2.4, 1.8, false)], { emEscala: true });
    expect(motivosSemEscala(sem)).toEqual(['sem-medida']);
    expect(paredesPorMedir(sem).map((w) => w.id)).toEqual(['norte2', 'leste2']);
    expect(motivosSemEscala(croquiCom([...medido(), ...aoLado()], { emEscala: true }))).toEqual([]);
    // A largura total da casa também não diz a largura de cada um.
    const total: Cota = { ...cota('c', 0, 0, 6.55, 0, aferida(6.55)), a: { x: 0, y: 0, ancora: { id: 'norte', ponto: 'a' } }, b: { x: 6.55, y: 0, ancora: { id: 'norte2', ponto: 'b' } } };
    expect(paredesPorMedir(croquiCom([...sem.elementos, total])).map((w) => w.id)).toEqual(['norte2', 'leste2']);
  });

  it('puxadinho de três paredes precisa das próprias medidas; divisória sozinha, não', () => {
    const [norte, leste, sul] = aoLado(2.4, 1.8, false) as [Parede, Parede, Parede];
    expect(paredesPorMedir(croquiCom([...medido(), norte, leste, sul])).map((w) => w.id)).toEqual(['norte2', 'leste2']);
    expect(paredesPorMedir(croquiCom([...medido(), parede('divisoria', 2, 0, 2, 3)]))).toEqual([]);
    // Vale a distância medida até a parede em que ele se apoia.
    const ate = (id: string, a: string, b: string): Cota => ({ ...cota(id, 4, 1, 6.55, 1, aferida(2.55)), a: { x: 4, y: 1, ancora: { id: a, ponto: 'meio' } }, b: { x: 6.55, y: 1, ancora: { id: b, ponto: 'meio' } } });
    expect(paredesPorMedir(croquiCom([...medido(), norte, leste, sul, ate('c', 'leste', 'leste2')])).map((w) => w.id)).toEqual(['leste2']);
  });

  it('precisa da declaração do Perito', () => {
    expect(motivosSemEscala(croquiCom(medido()))).toEqual(['nao-declarada']);
  });

  it('cai quando uma medida digitada não bate com o desenho', () => {
    const c = croquiCom([...medido(), cota('c', 0, 0, 2, 0, aferida(2.5))], { emEscala: true });
    expect(motivosSemEscala(c)).toEqual(['divergencia']);
    expect(divergencias(c)).toMatchObject([{ digitada: 2.5, noDesenho: 2 }]);
  });

  it('foto não calibrada é sempre ilustrativa', () => {
    const foto = { id: 'f', tipo: 'imagem', imagem: 'x', x: 0, y: 0, giro: 0, largura: 4, altura: 3, opacidade: 1, perspectiva: false, travado: true } as const;
    expect(motivosSemEscala(croquiCom([foto, ...comLargura()], { emEscala: true }))).toContain('imagem');
  });
});

describe('tolerância', () => {
  it('2% ou 1 mm na imagem, o que for maior', () => {
    expect(confere(4, 4.079, 0.04)).toBe(true);
    expect(confere(4, 4.09, 0.04)).toBe(false);
    expect(confere(0.5, 0.539, 0.04)).toBe(true);
    expect(confere(0.5, 0.55, 0.04)).toBe(false);
  });
});

describe('ajustar o desenho', () => {
  it('digitar a medida da parede muda o desenho e não o número', () => {
    const c = definirMedidaDaParede(croquiCom(comodo()), 'norte', aferida(4.37));
    const norte = c.elementos[0] as Parede;
    expect(medidaNoDesenho(norte)).toBeCloseTo(4.37, 12);
    expect(norte.medida).toEqual(aferida(4.37));
  });

  it('leva o vestígio preso à cota até a distância digitada', () => {
    const presa: Cota = { ...cota('c', 0, 1, 1, 1, aferida(1.5)), a: { x: 0, y: 1, ancora: { id: 'oeste', ponto: 'pe' } }, b: { x: 1, y: 1, ancora: { id: 'v', ponto: 'c' } } };
    const c = ajustarDesenhoACota(croquiCom([...comodo(), vestigio('v', 1), presa]), 'c')!;
    expect(c.elementos.find((e) => e.id === 'v')).toMatchObject({ x: 1.5, y: 1 });
    expect(medidaNoDesenho(c.elementos.at(-1) as Cota)).toBeCloseTo(1.5, 12);
  });

  it('sem objeto preso, estica a ponta solta', () => {
    const c = ajustarDesenhoACota(croquiCom([cota('c', 0, 0, 3, 4, aferida(10))]), 'c')!;
    expect(c.elementos[0]).toMatchObject({ b: { x: 6, y: 8 } });
  });

  it('entre duas paredes, não adivinha qual deve andar', () => {
    const presa: Cota = { ...cota('c', 0, 1, 4, 1, aferida(5)), a: { x: 0, y: 1, ancora: { id: 'oeste', ponto: 'pe' } }, b: { x: 4, y: 1, ancora: { id: 'leste', ponto: 'pe' } } };
    expect(ajustarDesenhoACota(croquiCom([...comodo(), presa]), 'c')).toBeNull();
  });

  it('entre os cantos da mesma parede, muda a parede', () => {
    const presa: Cota = { ...cota('c', 0, 0, 4, 0, aferida(5)), a: { x: 0, y: 0, ancora: { id: 'norte', ponto: 'a' } }, b: { x: 4, y: 0, ancora: { id: 'norte', ponto: 'b' } } };
    const c = ajustarDesenhoACota(croquiCom([...comodo(), presa]), 'c')!;
    expect(medidaNoDesenho(c.elementos[0] as Parede)).toBeCloseTo(5, 12);
  });
});

it('o croqui gravado e lido de volta é o mesmo', () => {
  const c = croquiCom([...comLargura(), cota('c', 0, 0, 1, 1), vestigio('v', 1, 1, 1, 'estojo')], { emEscala: true });
  expect(esquemaCroqui.parse(JSON.parse(JSON.stringify(c)))).toEqual(c);
  expect(trocar(c, 'nenhum', (e) => e)).toEqual(c);
});
