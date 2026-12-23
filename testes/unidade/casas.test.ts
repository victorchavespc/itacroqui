// Casas com mais de um cômodo: desenhadas à mão, copiadas e corrigidas. Tudo inventado; nenhum dado de caso real.
import { describe, expect, it } from 'vitest';
import { criarParede, definirMedidaDaParede, duplicar } from '../../src/dominio/croqui.ts';
import { distancia, escalar, mesmoPonto, type Ponto, projetar, soma, sub } from '../../src/dominio/geometria.ts';
import { divergencias, paredesPorMedir, temEscala } from '../../src/dominio/medidas.ts';
import { comprimento, corpoDaParede, paraFora, voltaFechada } from '../../src/dominio/paredes.ts';
import { type Croqui, doTipo, type Parede } from '../../src/dominio/tipos.ts';
import { aferida, aoLado, comodo, cota, croquiCom, parede } from './apoio.ts';

const paredes = (c: Croqui) => doTipo(c.elementos, 'parede');
const por = (c: Croqui, id: string) => paredes(c).find((w) => w.id === id)!;

/** Desenha uma parede atrás da outra, como quem toca nos cantos. */
function desenhar(croqui: Croqui, pontos: readonly (readonly [number, number])[]) {
  let c = croqui;
  let [x, y] = pontos[0]!;
  const novas: Parede[] = [];
  let fechou = false;
  for (const [ate_x, ate_y] of pontos.slice(1)) {
    const r = criarParede(c, { x, y }, { x: ate_x, y: ate_y });
    c = r.croqui;
    novas.push(r.parede);
    fechou = r.fechou;
    ({ x, y } = r.parede.b);
  }
  return { croqui: c, novas: novas.map((w) => por(c, w.id)), fechou };
}

const medido = () => comodo(4, 3).map((w) => (w.id === 'norte' ? { ...w, medida: aferida(4) } : w.id === 'oeste' ? { ...w, medida: aferida(3) } : w));

describe('segundo cômodo desenhado à mão, encostado no primeiro', () => {
  // De canto a canto do primeiro cômodo, nos quatro lados e nos dois sentidos.
  const voltas = {
    direita: [[4, 0], [6.15, 0], [6.15, 3], [4, 3]],
    'direita, ao contrário': [[4, 3], [6.15, 3], [6.15, 0], [4, 0]],
    esquerda: [[0, 0], [-2.15, 0], [-2.15, 3], [0, 3]],
    'em cima': [[0, 0], [0, -2.15], [4, -2.15], [4, 0]],
    embaixo: [[4, 3], [4, 5.15], [0, 5.15], [0, 3]],
    'num pedaço da parede': [[4, 1], [6.15, 1], [6.15, 2.5], [4, 2.5]],
  } as const;

  it.each(Object.entries(voltas))('%s: fecha, com a medida contada da face de fora', (_, pontos) => {
    const antes = medido();
    const { croqui, novas, fechou } = desenhar(croquiCom(antes), pontos);
    expect(fechou).toBe(true);
    // O primeiro cômodo fica como estava.
    expect(paredes(croqui).slice(0, 4)).toEqual(antes);
    // As duas paredes que saem do primeiro têm 2,00 m: 2,15 menos a espessura da parede em comum.
    expect(comprimento(novas[0]!)).toBeCloseTo(2, 9);
    expect(comprimento(novas[2]!)).toBeCloseTo(2, 9);
    const volta = voltaFechada(paredes(croqui), novas[0]!.id)!;
    expect(volta.ids).toHaveLength(4);
    expect(volta.ids.some((id) => antes.some((w) => w.id === id))).toBe(false);
    // A espessura cresce para fora do cômodo novo.
    const centro = { x: volta.cantos.reduce((s, p) => s + p.x, 0) / 4, y: volta.cantos.reduce((s, p) => s + p.y, 0) / 4 };
    for (const id of volta.ids) {
      const [a, , , d] = corpoDaParede(por(croqui, id));
      expect(escalar(sub(d, a), sub(a, centro))).toBeGreaterThan(0);
    }
  });

  it('só tem escala com as medidas dele', () => {
    const { croqui, novas } = desenhar(croquiCom(medido(), { emEscala: true }), voltas.direita);
    expect(temEscala(croqui)).toBe(false);
    const comLargura = definirMedidaDaParede(croqui, novas[0]!.id, aferida(2.4));
    expect(paredesPorMedir(comLargura)).toHaveLength(1);
    const completo = definirMedidaDaParede(comLargura, novas[1]!.id, aferida(3));
    expect(temEscala(completo)).toBe(true);
    expect(paredes(completo).slice(0, 4)).toEqual(medido());
  });

  it('a caixa desenhada dentro do cômodo também fecha', () => {
    const { croqui, novas, fechou } = desenhar(croquiCom(medido()), [[4, 1], [2.8, 1], [2.8, 2.5], [4, 2.5]]);
    expect(fechou).toBe(true);
    expect(comprimento(novas[0]!)).toBeCloseTo(1.2, 9);
    expect(voltaFechada(paredes(croqui), novas[1]!.id)!.ids).toHaveLength(4);
  });

  it('a divisória não fecha cômodo nem muda de tamanho', () => {
    const { croqui, novas, fechou } = desenhar(croquiCom(medido()), [[2, 0], [2, 3]]);
    expect(fechou).toBe(false);
    expect(novas[0]).toMatchObject({ a: { x: 2, y: 0 }, b: { x: 2, y: 3 } });
    expect(paredes(croqui)).toHaveLength(5);
  });

  it('em paredes ainda abertas, a nova continua do canto', () => {
    const { croqui, novas } = desenhar(croquiCom([]), [[0, 3], [4, 3], [4, 0], [0, 0], [0, 3]]);
    expect(paredes(croqui)).toHaveLength(4);
    expect(novas.map(comprimento)).toEqual([4, 3, 4, 3]);
    expect(corpoDaParede(novas[0]!)[2].y).toBeCloseTo(3.15, 9);
  });
});

describe('dois cômodos que dividem a mesma parede', () => {
  const divididos = [...comodo(4, 3), parede('s2', 4, 3, 6, 3), parede('l2', 6, 3, 6, 0), parede('n2', 6, 0, 4, 0)];
  it('cada parede é achada no cômodo dela', () => {
    for (const id of ['s2', 'l2', 'n2']) expect([...voltaFechada(divididos, id)!.ids].sort()).toEqual(['l2', 'leste', 'n2', 's2']);
    for (const id of ['norte', 'sul', 'oeste']) expect([...voltaFechada(divididos, id)!.ids].sort()).toEqual(['leste', 'norte', 'oeste', 'sul']);
  });
  it('a medida de um não vale para o outro', () => {
    const c = croquiCom(divididos.map((w) => ({ ...w, medida: ['norte', 'oeste'].includes(w.id) ? aferida(comprimento(w)) : w.medida })), { emEscala: true });
    expect(paredesPorMedir(c).map((w) => w.id).sort()).toEqual(['leste', 's2']);
  });
  it('paredes repetidas no mesmo lugar não fecham cômodo', () => {
    expect(voltaFechada([parede('a', 0, 0, 3, 0), parede('b', 3, 0, 0, 0)], 'a')).toBeNull();
  });
});

describe('cópia', () => {
  it('não leva a medida digitada: ninguém aferiu a cópia', () => {
    const c = croquiCom([...medido(), cota('m', 1, 1, 2, 1, aferida(1))], { emEscala: true });
    expect(temEscala(c)).toBe(true);
    const { croqui, novos } = duplicar(c, [...medido().map((w) => w.id), 'm'], { x: 6, y: 0 });
    const copias = croqui.elementos.filter((e) => novos.includes(e.id));
    expect(copias).toHaveLength(5);
    for (const e of copias) expect(e).toMatchObject({ medida: { tipo: 'calculada' } });
    expect(croqui.elementos.slice(0, 5)).toEqual(c.elementos);
    expect(temEscala(croqui)).toBe(false);
  });
});

describe('corrigir uma medida em casas sorteadas', () => {
  let semente = 20260101;
  const acaso = () => ((semente = (semente * 48271) % 2147483647) / 2147483647);
  const entre = (a: number, b: number) => Math.round((a + (b - a) * acaso()) * 100) / 100;

  /** De um a quatro cômodos em fila, alinhados ou desencontrados, com ou sem medidas, e às vezes uma divisória. */
  function casa(): Parede[] {
    const l = entre(2, 6);
    const c = entre(2, 5);
    const todas = [...comodo(l, c)];
    if (acaso() < 0.4) todas.push(parede('divisoria', l / 2, 0, l / 2, c));
    let [x, y, anterior] = [l - 4, 0, c];
    for (let i = 0, n = Math.floor(acaso() * 4); i < n; i++) {
      const [largura, fundo] = [entre(1.2, 5), acaso() < 0.4 ? anterior : entre(1.2, 6)];
      if (acaso() < 0.6) y += entre(0.3 - fundo, anterior - 0.3);
      const passo = { x, y };
      todas.push(...aoLado(largura, fundo, acaso() < 0.5).map((w) => ({ ...w, id: `${w.id}-${i}`, a: soma(w.a, passo), b: soma(w.b, passo) })));
      x += largura + 0.15;
      anterior = fundo;
    }
    return todas;
  }
  const vetor = (w: Parede): Ponto => sub(w.b, w.a);
  const encostada = (v: Parede, w: Parede) => {
    const altura = escalar(sub(v.a, w.a), paraFora(w));
    const [s, t] = [projetar(v.a, w.a, w.b).t, projetar(v.b, w.a, w.b).t];
    return Math.abs(escalar(paraFora(v), paraFora(w)) + 1) < 1e-9 && Math.abs(altura - w.espessura) < 1e-6 && Math.max(s, t) > 0.01 && Math.min(s, t) < 0.99;
  };

  it('a parede fica com a medida exata e nada mais se deforma', () => {
    for (let vez = 0; vez < 400; vez++) {
      const antes = casa();
      const w = antes[Math.floor(acaso() * antes.length)]!;
      if (w.id === 'divisoria') continue;
      const valor = entre(comprimento(w) * 0.8, comprimento(w) * 1.6);
      const c = definirMedidaDaParede(croquiCom(antes), w.id, aferida(valor));
      const depois = paredes(c);
      const onde = `casa ${vez}, ${w.id} de ${comprimento(w).toFixed(2)} para ${valor}: ${antes.map((v) => v.id).join(' ')}`;
      expect(comprimento(por(c, w.id)), onde).toBeCloseTo(valor, 9);
      expect(divergencias(c).filter((d) => d.elemento.id === w.id), onde).toEqual([]);
      const doComodo = voltaFechada(antes, w.id)!.ids;
      antes.forEach((v, i) => {
        const d = depois[i]!;
        // Os outros cômodos não mudam de tamanho nem de forma.
        if (!doComodo.includes(v.id) && v.id !== 'divisoria') expect(distancia(vetor(d), vetor(v)), `${onde}; mudou ${v.id}`).toBeLessThan(1e-9);
        for (const [j, u] of antes.entries()) {
          // Os cantos continuam fechados e as paredes encostadas continuam encostadas.
          for (const p of ['a', 'b'] as const) for (const q of ['a', 'b'] as const) if (mesmoPonto(v[p], u[q])) expect(mesmoPonto(d[p], depois[j]![q]), `${onde}; abriu ${v.id} e ${u.id}`).toBe(true);
          if (i !== j && encostada(v, u)) expect(Math.abs(escalar(sub(d.a, depois[j]!.a), paraFora(depois[j]!)) - u.espessura), `${onde}; soltou ${v.id} de ${u.id}`).toBeLessThan(1e-6);
        }
      });
    }
  });
});
