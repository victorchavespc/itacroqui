import { describe, expect, it } from 'vitest';
import { migrar } from '../../src/dominio/formato.ts';
import { calibrar, fotosSemCalibrar, pontaNaFoto, pontosProximos } from '../../src/dominio/calibracao.ts';
import { ajustarDesenhoACota } from '../../src/dominio/croqui.ts';
import { distancia, type Ponto } from '../../src/dominio/geometria.ts';
import { medidaNoDesenho, motivosSemEscala, paredesPorMedir } from '../../src/dominio/medidas.ts';
import { type Cota, type Croqui, type Elemento, esquemaCroqui, type Imagem, type Medida, type Parede, VERSAO_DO_FORMATO } from '../../src/dominio/tipos.ts';
import { aferida, calculada, comodo, cota, croquiCom, foto, parede, vestigio, via } from './apoio.ts';

/** Medida entre dois pontos da imagem. */
const naFoto = (f: Imagem, a: Ponto, b: Ponto, medida: Medida = calculada): Cota => ({ ...cota('regua', 0, 0, 0, 0, medida), a: pontaNaFoto(f, a), b: pontaNaFoto(f, b) });
const pegar = <T extends Elemento>(c: Croqui, id: string) => c.elementos.find((e) => e.id === id) as T;

describe('calibração por dois pontos', () => {
  it('a imagem fica do tamanho que a distância digitada diz', () => {
    const f = foto(8, 6);
    // Dois pontos a 2 no desenho provisório, a 5 metros no local: tudo cresce duas vezes e meia.
    const c = calibrar(croquiCom([f, naFoto(f, { x: 3, y: 3 }, { x: 5, y: 3 }, aferida(5))]), 'regua', 5);
    expect(pegar<Imagem>(c, 'foto')).toMatchObject({ largura: 20, altura: 15, x: 4, y: 3 });
    expect(medidaNoDesenho(pegar<Cota>(c, 'regua'))).toBeCloseTo(5, 12);
  });

  it('vale para imagem girada e pontos na diagonal', () => {
    const f = foto(8, 6, { giro: 30 });
    const c = calibrar(croquiCom([f, naFoto(f, { x: 2, y: 2 }, { x: 5, y: 4.5 }, aferida(11.3))]), 'regua', 11.3);
    expect(medidaNoDesenho(pegar<Cota>(c, 'regua'))).toBeCloseTo(11.3, 9);
  });

  it('o que estava desenhado continua no mesmo lugar da foto', () => {
    const f = foto(8, 6);
    const antes = croquiCom([f, parede('w', 1, 1, 3, 1), { ...vestigio('v', 1, 7, 5), largura: 0.3, altura: 0.2 }, naFoto(f, { x: 3, y: 3 }, { x: 5, y: 3 }, aferida(5))]);
    const c = calibrar(antes, 'regua', 5);
    const naImagem = (croqui: Croqui, p: Ponto) => {
      const i = pegar<Imagem>(croqui, 'foto');
      return [(p.x - i.x) / i.largura, (p.y - i.y) / i.altura].map((n) => Number(n.toFixed(9)));
    };
    expect(naImagem(c, pegar<Parede>(c, 'w').a)).toEqual(naImagem(antes, { x: 1, y: 1 }));
    // Objeto tem tamanho real: só muda de lugar.
    const v = c.elementos.find((e) => e.id === 'v')!;
    expect(naImagem(c, v as unknown as Ponto)).toEqual(naImagem(antes, { x: 7, y: 5 }));
    expect(v).toMatchObject({ largura: 0.3, altura: 0.2 });
  });

  it('parede e via com medida digitada não mudam de tamanho', () => {
    const f = foto(8, 6);
    const [norte, ...resto] = comodo(2, 1.5) as [Parede, ...Parede[]];
    const rua = via('reta', { medidas: { largura: aferida(7) } });
    const c = calibrar(croquiCom([f, { ...norte, medida: aferida(2) }, ...resto, rua, naFoto(f, { x: 3, y: 3 }, { x: 5, y: 3 }, aferida(5))]), 'regua', 5);
    expect(distancia(pegar<Parede>(c, 'norte').a, pegar<Parede>(c, 'norte').b)).toBeCloseTo(2, 12);
    expect(distancia(pegar<Parede>(c, 'leste').a, pegar<Parede>(c, 'leste').b)).toBeCloseTo(1.5, 12);
    expect(pegar(c, 'via')).toMatchObject({ largura: 7, bracos: [12, 12] });
  });

  it('medida impossível não muda nada', () => {
    const f = foto();
    const c = croquiCom([f, naFoto(f, { x: 3, y: 3 }, { x: 3, y: 3 })]);
    expect(calibrar(c, 'regua', 5)).toBe(c);
    expect(calibrar(c, 'nenhuma', 5)).toBe(c);
  });

  it('avisa quando os dois pontos estão perto demais', () => {
    expect(pontosProximos(foto(8, 6), { x: 1, y: 1 }, { x: 1.5, y: 1 })).toBe(true);
    expect(pontosProximos(foto(8, 6), { x: 1, y: 1 }, { x: 3, y: 1 })).toBe(false);
  });
});

describe('escala com foto', () => {
  const f = foto(8, 6);
  const regua = naFoto(f, { x: 3, y: 3 }, { x: 5, y: 3 }, aferida(2));

  it('sem os dois pontos, não há escala', () => {
    const c = croquiCom([f, cota('c', 0, 0, 2, 0, aferida(2))], { emEscala: true });
    expect(fotosSemCalibrar(c)).toHaveLength(1);
    expect(motivosSemEscala(c)).toEqual(['imagem']);
  });
  it('calibrada, tem', () => {
    expect(motivosSemEscala(croquiCom([f, regua], { emEscala: true }))).toEqual([]);
  });
  it('em perspectiva nunca tem, mesmo com medida digitada', () => {
    const c = croquiCom([{ ...f, perspectiva: true }, regua], { emEscala: true });
    expect(fotosSemCalibrar(c)).toEqual([]);
    expect(motivosSemEscala(c)).toEqual(['perspectiva']);
  });
  it('se a imagem muda de tamanho, a medida deixa de bater e oferece ajustar', () => {
    const c = croquiCom([{ ...f, largura: 10, altura: 7.5 }, { ...regua, b: { ...regua.b, x: 5.5 } }], { emEscala: true });
    expect(motivosSemEscala(c)).toEqual(['divergencia']);
    expect(motivosSemEscala(ajustarDesenhoACota(c, 'regua')!)).toEqual([]);
  });
  it('parede traçada por cima da imagem calibrada já tem medida; a que está fora, não', () => {
    const dentro = parede('dentro', 1, 1, 3, 1);
    const fora = parede('fora', 20, 1, 23, 1);
    expect(paredesPorMedir(croquiCom([f, regua, dentro, fora])).map((w) => w.id)).toEqual(['fora']);
    expect(paredesPorMedir(croquiCom([f, dentro]))).toHaveLength(1);
  });
  it('via por cima de imagem calibrada precisa da própria largura', () => {
    expect(motivosSemEscala(croquiCom([f, regua, via('reta')], { emEscala: true }))).toEqual(['sem-medida']);
    expect(motivosSemEscala(croquiCom([f, regua, via('reta', { medidas: { largura: aferida(7) } })], { emEscala: true }))).toEqual([]);
  });
});

it('croqui salvo na fase 1 abre completo', () => {
  // Como a fase 1 gravava: versão 1 e nenhum dos campos novos.
  const antigo = JSON.parse(JSON.stringify(croquiCom([...comodo(), cota('c', 0, 0, 1, 1, aferida(1.41)), vestigio('v', 1), foto()])));
  antigo.versao = 1;
  delete antigo.saida.amarracao;
  for (const e of antigo.elementos) for (const campo of ['medir', 'mostrar', 'perspectiva']) delete e[campo];
  const lido = esquemaCroqui.parse(migrar(antigo));
  expect(lido.versao).toBe(VERSAO_DO_FORMATO);
  expect(lido.saida.amarracao).toBe(true);
  expect(lido.elementos).toEqual([...comodo(), cota('c', 0, 0, 1, 1, aferida(1.41)), vestigio('v', 1), foto()]);
});
