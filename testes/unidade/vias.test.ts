import { describe, expect, it } from 'vitest';
import { distancia, distanciaAoSegmento, type Ponto } from '../../src/dominio/geometria.ts';
import { esquemaCroqui, type Via } from '../../src/dominio/tipos.ts';
import {
  cabeNaPista,
  comMedida,
  comSaidas,
  daVia,
  desenhoDaVia,
  eixoPerto,
  esticarBraco,
  lugaresDasMedidas,
  lugaresNaPista,
  maisPertoNaLinha,
  medidasQueDefinem,
  montarVia,
  paraVia,
  pontasDosBracos,
  pontoNaLinha,
  raioDeFora,
  type ViaPronta,
} from '../../src/dominio/vias.ts';
import { aferida, croquiCom, via } from './apoio.ts';

const FORMAS: Via['forma'][] = ['reta', 'curva', 'cruzamento', 't', 'rotatoria'];
const area = (p: readonly Ponto[]) => Math.abs(p.reduce((s, a, i) => s + a.x * p[(i + 1) % p.length]!.y - p[(i + 1) % p.length]!.x * a.y, 0) / 2);

/** Dois lados do contorno que se cruzam: sinal de esquina desenhada pelo avesso. */
function seCruza(p: readonly Ponto[]): boolean {
  const lado = (a: Ponto, b: Ponto, c: Ponto) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 2; j < p.length; j++) {
      if (i === 0 && j === p.length - 1) continue;
      const [a, b, c, d] = [p[i]!, p[i + 1]!, p[j]!, p[(j + 1) % p.length]!];
      if (lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0) return true;
    }
  }
  return false;
}

describe('contorno', () => {
  it('na reta, é o comprimento desenhado vezes a largura', () => {
    expect(area(desenhoDaVia(via('reta')).pista)).toBeCloseTo(24 * 7, 9);
    expect(area(desenhoDaVia(via('reta', { canteiro: 2 })).pista)).toBeCloseTo(24 * 16, 9);
    expect(area(desenhoDaVia(via('reta', { beira: 'calcada', margem: 2.5 })).contorno)).toBeCloseTo(24 * 12, 9);
  });

  it('no cruzamento e no T, soma as vias e o arredondado das esquinas', () => {
    const cunha = (r: number) => r * r * (1 - Math.PI / 4);
    expect(area(desenhoDaVia(via('cruzamento')).pista)).toBeCloseTo(30 * 7 + 6 * (24 - 7) + 4 * cunha(4), 0);
    expect(area(desenhoDaVia(via('t')).pista)).toBeCloseTo(30 * 7 + 6 * (12 - 3.5) + 2 * cunha(4), 0);
    expect(area(desenhoDaVia(via('t', { esquina: 0 })).pista)).toBeCloseTo(30 * 7 + 6 * (12 - 3.5), 9);
  });

  it('na curva, a pista tem a mesma largura do começo ao fim', () => {
    const v = via('curva', { raio: 20, angulo: 70 });
    const [fora, dentro] = desenhoDaVia(v).bordas as [Ponto[], Ponto[]];
    for (const p of fora) expect(maisPertoNaLinha(dentro, p).distancia).toBeCloseTo(7, 1);
    // O eixo passa pelo ponto da via, a um raio do centro da curva.
    expect(distancia(daVia(v, { x: 0, y: 20 }), v)).toBeCloseTo(20, 9);
  });

  it('na rotatória, a pista envolve a ilha com a largura do anel', () => {
    const v = via('rotatoria');
    const d = desenhoDaVia(v);
    expect(area(d.ilhas[0]!)).toBeCloseTo(Math.PI * 25, 0);
    expect(raioDeFora(v)).toBe(11);
    for (const p of d.pista) expect(Math.hypot(p.x, p.y)).toBeGreaterThan(10.9);
  });

  it.each(FORMAS)('%s: não se cruza, com qualquer medida razoável', (forma) => {
    for (const largura of [3, 7, 14]) {
      for (const esquina of [0, 1.5, 6]) {
        for (const angulo of [45, 90, 130]) {
          for (const beira of ['nenhuma', 'calcada'] as const) {
            const v = via(forma, { largura, esquina, angulo, beira, transversal: 5, margem: 2 });
            const d = desenhoDaVia(v);
            const nome = JSON.stringify({ largura, esquina, angulo, beira });
            expect(seCruza(d.pista), `pista ${nome}`).toBe(false);
            expect(seCruza(d.contorno), `calçada ${nome}`).toBe(false);
            expect(area(d.contorno), nome).toBeGreaterThanOrEqual(area(d.pista) - 1e-6);
          }
        }
      }
    }
  });
});

describe('medidas da via', () => {
  it('cada medida liga dois pontos à distância certa', () => {
    const casos: [Via, string, number][] = [
      [via('reta'), 'largura', 7],
      [via('reta', { canteiro: 2 }), 'canteiro', 2],
      [via('reta', { beira: 'acostamento', margem: 2.5 }), 'margem', 2.5],
      [via('curva'), 'raio', 30],
      [via('cruzamento', { angulo: 60 }), 'transversal', 6],
      [via('rotatoria'), 'ilha', 10],
      [via('rotatoria'), 'anel', 6],
    ];
    for (const [v, campo, valor] of casos) {
      const l = lugaresDasMedidas({ ...v, giro: 35, x: 3, y: -2 }).find((x) => x.campo === campo)!;
      expect(distancia(l.a, l.b), `${v.forma} ${campo}`).toBeCloseTo(valor, 9);
    }
  });

  it('a largura é medida de meio-fio a meio-fio', () => {
    for (const forma of FORMAS) {
      const v = via(forma);
      const l = lugaresDasMedidas(v)[0]!;
      const { bordas } = desenhoDaVia(v);
      const ate = (p: Ponto) => Math.min(...bordas.flatMap((b) => b.slice(1).map((q, i) => distanciaAoSegmento(p, b[i]!, q))));
      expect(ate(l.a), forma).toBeCloseTo(0, 6);
      expect(ate(l.b), forma).toBeCloseTo(0, 6);
    }
  });

  it('a digitada passa a ser o tamanho do desenho', () => {
    const v = comMedida(via('reta'), 'largura', aferida(6.8));
    expect(v.largura).toBe(6.8);
    expect(area(desenhoDaVia(v).pista)).toBeCloseTo(24 * 6.8, 9);
    expect(comMedida(v, 'largura', { tipo: 'calculada' }).largura).toBe(6.8);
  });

  it('pede só o que define a forma', () => {
    expect(medidasQueDefinem(via('reta'))).toEqual(['largura']);
    expect(medidasQueDefinem(via('cruzamento', { beira: 'calcada' }))).toEqual(['largura', 'transversal', 'margem']);
    expect(medidasQueDefinem(via('rotatoria'))).toEqual(['largura', 'ilha', 'anel']);
  });
});

describe('via pronta', () => {
  const base: ViaPronta = { ...via('reta'), id: 'rua', nome: 'Reta', titulo: 'Trecho de via', beira: 'calcada' };
  it('com medida digitada, não inventa a calçada', () => {
    expect(montarVia(base, {}, 'v').beira).toBe('calcada');
    expect(montarVia(base, { largura: aferida(6) }, 'v')).toMatchObject({ largura: 6, beira: 'nenhuma', medidas: { largura: aferida(6) } });
    expect(montarVia(base, { largura: aferida(6), margem: aferida(1.8) }, 'v')).toMatchObject({ beira: 'calcada', margem: 1.8 });
  });
  it('é um elemento válido do croqui', () => {
    const c = croquiCom([montarVia(base, { largura: aferida(6) }, 'v')]);
    expect(esquemaCroqui.parse(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
});

describe('mexer na via', () => {
  it('esticar um braço não muda o resto', () => {
    for (const forma of FORMAS) {
      const v = via(forma, { giro: 20, x: 5, y: 5 });
      const ponta = pontasDosBracos(v)[1]!;
      const novo = esticarBraco(v, ponta.indice, { x: ponta.ponto.x + ponta.direcao.x * 3, y: ponta.ponto.y + ponta.direcao.y * 3 });
      expect(novo.bracos[ponta.indice], forma).toBeCloseTo(v.bracos[ponta.indice]! + 3, 6);
      expect({ ...novo, bracos: v.bracos }).toEqual(v);
    }
  });
  it('do desenho para o local e de volta', () => {
    const v = via('t', { giro: 77, x: 4, y: -9 });
    const p = paraVia(v, daVia(v, { x: 3, y: 2 }));
    expect(p.x).toBeCloseTo(3, 12);
    expect(p.y).toBeCloseTo(2, 12);
  });
  it('um ponto do meio-fio continua no mesmo lugar dele', () => {
    const linha = desenhoDaVia(via('cruzamento')).bordas[0]!;
    const { ponto, t } = maisPertoNaLinha(linha, { x: 6, y: 6 });
    expect(distancia(pontoNaLinha(linha, t), ponto)).toBeLessThan(1e-9);
  });
});

describe('símbolo posto sobre a via', () => {
  it('entra ao longo da via, com o meio e a largura da pista', () => {
    const v = via('reta', { x: 10, y: 5 });
    expect(eixoPerto([v], { x: 11, y: 6 })).toEqual({ ponto: { x: 11, y: 5 }, largura: v.largura, giro: 90 });
    const emPe = eixoPerto([{ ...v, giro: 90 }], { x: 11, y: 6 })!;
    expect(emPe.giro).toBe(0);
    expect(emPe.ponto.x).toBeCloseTo(10);
    expect(emPe.ponto.y).toBeCloseTo(6);
  });

  it('no cruzamento, segue o braço em que está, fora do miolo', () => {
    const v = via('cruzamento');
    expect(eixoPerto([v], { x: 0.5, y: -9 })!.giro).toBe(0);
    expect(eixoPerto([v], { x: 9, y: 0.5 })!.giro).toBe(90);
    const doMiolo = eixoPerto([v], { x: 0.2, y: 0 })!;
    expect(distancia(doMiolo.ponto, v)).toBeGreaterThanOrEqual(v.transversal / 2);
  });

  it('fora da pista, nada muda', () => {
    expect(eixoPerto([via('reta')], { x: 0, y: 40 })).toBeNull();
    expect(eixoPerto([], { x: 0, y: 0 })).toBeNull();
  });

  const frenagem = { largura: 1.62, altura: 8, naVia: 'ao-longo' } as const;

  it('passou do meio-fio, da ponta da via ou por cima do canteiro: não cabe', () => {
    const v = via('reta', { largura: 8 });
    expect(cabeNaPista([v], { x: 0, y: 3 }, 1.62, 8, 90)).toBe(true);
    expect(cabeNaPista([v], { x: 0, y: 3.9 }, 1.62, 8, 90)).toBe(false);
    expect(cabeNaPista([v], { x: 9, y: 0 }, 1.62, 8, 90)).toBe(false);
    expect(cabeNaPista([v], { x: 0, y: 0 }, 8, 4, 90)).toBe(true);
    const avenida = via('reta', { largura: 7, canteiro: 2 });
    expect(cabeNaPista([avenida], { x: 0, y: 1.2 }, 1.62, 8, 90)).toBe(false);
    expect(cabeNaPista([avenida], { x: 0, y: 4 }, 1.62, 8, 90)).toBe(true);
    expect(cabeNaPista([via('rotatoria')], { x: 0, y: 0 }, 1, 1, 0)).toBe(false);
  });

  it('entre os lugares possíveis, fica com os que deixam o símbolo inteiro na pista', () => {
    const v = via('reta', { largura: 8 });
    const emCimaDoMeioFio = { x: 0, y: 3.9 };
    const justo = { x: 0, y: 3.1 };
    const folgado = { x: 0, y: 2 };
    expect(lugaresNaPista([v], [emCimaDoMeioFio, justo, folgado], frenagem)[0]).toEqual(folgado);
    expect(lugaresNaPista([v], [emCimaDoMeioFio, justo], frenagem)).toEqual([justo]);
    expect(lugaresNaPista([v], [{ x: 0, y: 30 }], frenagem)).toEqual([]);
  });

  it('pista menor que o símbolo: ele fica no meio dela', () => {
    expect(lugaresNaPista([via('reta', { largura: 1.5 })], [{ x: 1, y: 0.6 }], frenagem)).toEqual([{ x: 1, y: 0 }]);
  });

  it('a faixa de pedestres não passa da ponta da via', () => {
    const lugares = lugaresNaPista([via('reta')], [{ x: 11.5, y: 1 }, { x: 9, y: 1 }], { largura: 7, altura: 4, naVia: 'de-borda-a-borda' });
    expect(lugares).toEqual([{ x: 9, y: 0 }]);
  });
});

describe('linha mista e saídas da rotatória', () => {
  const doMeio = (v: Via) => desenhoDaVia(v).faixas.filter((f) => f.estilo === 'divisoria');
  it('cada lado da linha mista tem o seu traço', () => {
    const [cima, baixo] = doMeio(via('reta', { divisoria: 'continua-tracejada' }));
    expect(cima!.pontos[0]!.y).toBeLessThan(baixo!.pontos[0]!.y);
    expect([cima!.tracejada, baixo!.tracejada]).toEqual([false, true]);
    expect(doMeio(via('reta', { divisoria: 'tracejada-continua' })).map((f) => f.tracejada)).toEqual([true, false]);
  });
  it('mudar o número de saídas guarda as que já existiam', () => {
    const v = via('rotatoria', { bracos: [22, 24, 20, 21], medidas: { largura: aferida(7), ilha: aferida(10) } });
    expect(comSaidas(v, 3).bracos).toEqual([22, 24, 20]);
    expect(comSaidas(comSaidas(v, 2), 4).bracos).toEqual([22, 24, 22, 22]);
    expect(comSaidas(v, 3).medidas).toEqual(v.medidas);
  });
  it('sem saídas, a largura das vias deixa de existir', () => {
    const v = comSaidas(via('rotatoria', { medidas: { largura: aferida(7), ilha: aferida(10) } }), 0);
    expect(v.medidas).toEqual({ ilha: aferida(10) });
    expect(desenhoDaVia(v).pista.length).toBeGreaterThan(10);
    expect(comSaidas(v, 4).bracos.every((b) => b > 11)).toBe(true);
  });
});
