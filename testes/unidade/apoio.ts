// Peças usadas pelos testes. Tudo inventado; nenhum dado de caso real.
import type { Ambiente } from '../../src/dominio/papel.ts';
import { criarCroqui } from '../../src/dominio/croqui.ts';
import type { Amarracao, Cota, Croqui, Elemento, Imagem, Medida, MedidaDaAmarracao, Parede, Referencia, Vestigio, Via } from '../../src/dominio/tipos.ts';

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
  mostrar: true,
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
  medir: 'centro',
  travado: false,
});

export const referencia = (letra: string, x: number, y: number, ancora?: Referencia['ancora']): Referencia => ({
  id: `ponto-${letra}`,
  tipo: 'referencia',
  letra,
  descricao: `Ponto ${letra}`,
  x,
  y,
  marcadorMm: { dx: 0, dy: 0 },
  travado: false,
  ...(ancora ? { ancora } : {}),
});

const trena = (valor: number): MedidaDaAmarracao => ({ tipo: 'aferida', valor, casas: 2 });
export const triangulacao = (da: number, db: number, posicao: number | null = 0, mais: Partial<Amarracao> = {}): Amarracao => ({
  tipo: 'triangulacao',
  refs: ['ponto-A', 'ponto-B'],
  medidas: [trena(da), trena(db)],
  posicao,
  ponto: 'c',
  ...mais,
});
export const coordenadas = (x: number, y: number, posicao: number | null = 0, mais: Partial<Amarracao> = {}): Amarracao => ({
  ...triangulacao(x, y, posicao),
  tipo: 'coordenadas',
  refs: ['ponto-A'],
  ...mais,
});

export const foto = (largura = 8, altura = 6, mais: Partial<Imagem> = {}): Imagem => ({
  id: 'foto',
  tipo: 'imagem',
  imagem: 'x',
  x: largura / 2,
  y: altura / 2,
  giro: 0,
  largura,
  altura,
  opacidade: 1,
  perspectiva: false,
  travado: true,
  ...mais,
});

export const via = (forma: Via['forma'], mais: Partial<Via> = {}): Via => ({
  id: 'via',
  tipo: 'via',
  forma,
  x: 0,
  y: 0,
  giro: 0,
  bracos: { reta: [12, 12], curva: [10, 10], cruzamento: [15, 15, 12, 12], t: [15, 15, 12], rotatoria: [22, 22, 20, 20] }[forma],
  largura: 7,
  transversal: 6,
  canteiro: 0,
  raio: 30,
  pavimento: 'asfalto',
  ilha: 10,
  anel: 6,
  beira: 'nenhuma',
  margem: 2,
  angulo: 90,
  esquina: 4,
  faixas: 2,
  maoUnica: false,
  divisoria: 'tracejada',
  medidas: {},
  mostrarMedidas: true,
  travado: false,
  ...mais,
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
