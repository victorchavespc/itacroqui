// Peças usadas pelos testes. Tudo inventado; nenhum dado de caso real.
import type { Ambiente } from '../../src/dominio/papel.ts';
import { criarCroqui } from '../../src/dominio/croqui.ts';
import type { Cota, Croqui, Elemento, Medida, Parede, Vestigio } from '../../src/dominio/tipos.ts';

export const calculada: Medida = { tipo: 'calculada' };
export const aferida = (valor: number, casas = 2): Medida => ({ tipo: 'aferida', valor, casas });
export const informada = (valor: number, fonte: string, casas = 2): Medida => ({ tipo: 'informada', valor, casas, fonte });

export const parede = (id: string, ax: number, ay: number, bx: number, by: number, medida: Medida = calculada, lado: 1 | -1 = 1): Parede => ({
  id,
  tipo: 'parede',
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  espessura: 0.15,
  lado,
  medida,
  mostrarMedida: medida.tipo !== 'calculada',
  travado: false,
});

/** Cômodo em sentido horário a partir do canto noroeste. */
export const comodo = (l = 4, c = 3): Parede[] => [
  parede('norte', 0, 0, l, 0),
  parede('leste', l, 0, l, c),
  parede('sul', l, c, 0, c),
  parede('oeste', 0, c, 0, 0),
];

/** Segundo cômodo, encostado à direita do primeiro: a parede do meio é desenhada pelos dois. */
export const aoLado = (l = 2.4, c = 1.8, medido = true): Parede[] => {
  const [x, m] = [4.15, (v: number) => (medido ? aferida(v) : calculada)];
  return [
    parede('norte2', x, 0, x + l, 0, m(l)),
    parede('leste2', x + l, 0, x + l, c, m(c)),
    parede('sul2', x + l, c, x, c),
    parede('oeste2', x, c, x, 0),
  ];
};

export const cota = (id: string, ax: number, ay: number, bx: number, by: number, medida: Medida = calculada): Cota => ({
  id,
  tipo: 'cota',
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  afastamentoMm: 0,
  medida,
  travado: false,
});

export const vestigio = (id: string, numero: number, x = 1, y = 1, simbolo: string | null = null): Vestigio => ({
  id,
  tipo: 'vestigio',
  numero,
  descricao: `Vestígio ${id}`,
  simbolo,
  x,
  y,
  giro: 0,
  largura: 0.05,
  altura: 0.05,
  espelhar: false,
  marcadorMm: { dx: 0, dy: 0 },
  travado: false,
});

export const croquiCom = (elementos: Elemento[], mudar: Partial<Croqui> = {}): Croqui => ({
  ...criarCroqui('interno', 'Croqui 01: Planta de teste'),
  elementos,
  ...mudar,
});

/** Mede texto por aproximação: basta para testar a folha sem um navegador. */
export const ambiente = (mm = 0.04): Ambiente => ({
  mm,
  simbolo: (id) => (id === 'estojo' ? { minimoMm: 4 } : {}),
  medirTexto: (texto, tamanho) => texto.length * tamanho * 0.5,
});
