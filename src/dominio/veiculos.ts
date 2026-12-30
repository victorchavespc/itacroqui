// Vistas de um veículo na mesma folha, todas na mesma proporção. As proporções vêm da biblioteca; as medidas, do Perito.
import { z } from 'zod';
import { novoId } from './croqui.ts';

import type { Cota, Elemento, Medida, SimboloNoCroqui, Texto } from './tipos.ts';

export const VISTAS = ['superior', 'lateral-esquerda', 'lateral-direita', 'frente', 'traseira'] as const;
export type Vista = (typeof VISTAS)[number];
export const NOME_DA_VISTA: Record<Vista, string> = {
  superior: 'Vista superior',
  'lateral-esquerda': 'Lateral esquerda',
  'lateral-direita': 'Lateral direita',
  frente: 'Frente',
  traseira: 'Traseira',
};

export const MEDIDAS_DE_VEICULO = ['comprimento', 'largura', 'altura'] as const;
export type MedidaDoVeiculo = (typeof MEDIDAS_DE_VEICULO)[number];
export type MedidasDoVeiculo = Partial<Record<MedidaDoVeiculo, Medida>>;

/** Um veículo da lista do manifest.json. Os símbolos dele se chamam "carro-superior", "carro-frente" e assim por diante. */
export const esquemaVeiculo = z.object({ id: z.string(), nome: z.string(), titulo: z.string() });
export type Veiculo = z.infer<typeof esquemaVeiculo>;

type Tamanho = (simbolo: string) => { largura: number; altura: number } | undefined;

const USA: Record<Vista, readonly MedidaDoVeiculo[]> = {
  superior: ['comprimento', 'largura'],
  'lateral-esquerda': ['comprimento', 'altura'],
  'lateral-direita': ['comprimento', 'altura'],
  frente: ['largura', 'altura'],
  traseira: ['largura', 'altura'],
};

/** Medidas que definem o tamanho das vistas escolhidas. Com todas digitadas, o croqui pode ter escala. */
export const medidasDasVistas = (vistas: readonly Vista[]): MedidaDoVeiculo[] => MEDIDAS_DE_VEICULO.filter((m) => vistas.some((v) => USA[v].includes(m)));

/** Vista de cima à esquerda, em pé; as outras em coluna, à direita. */
export function montarVeiculo(veiculo: Pick<Veiculo, 'id'>, vistas: readonly Vista[], medidas: MedidasDoVeiculo, tamanho: Tamanho): Elemento[] {
  const deCima = tamanho(`${veiculo.id}-superior`)!;
  const deLado = tamanho(`${veiculo.id}-lateral-esquerda`)!;
  const valor = (m: MedidaDoVeiculo, modelo: number) => {
    const digitada = medidas[m];
    return digitada && digitada.tipo !== 'calculada' ? digitada.valor : modelo;
  };
  const c = valor('comprimento', deCima.altura);
  const l = valor('largura', deCima.largura);
  const a = valor('altura', deLado.altura);
  const vao = c * 0.1;
  const tem = (v: Vista) => vistas.includes(v);

  const simbolos = new Map<Vista, SimboloNoCroqui>();
  const nomes: Texto[] = [];
  const por = (v: Vista, x: number, y: number, largura: number, altura: number) => {
    simbolos.set(v, { id: novoId(), tipo: 'simbolo', simbolo: `${veiculo.id}-${v}`, x: x + largura / 2, y: y + altura / 2, giro: 0, largura, altura, espelhar: false, travado: false });
    nomes.push({ id: novoId(), tipo: 'texto', x: x + largura / 2, y: y + altura + vao * 0.42, giro: 0, texto: NOME_DA_VISTA[v], tamanho: 'pequeno', negrito: false, cor: 'preto', travado: false });
  };

  // Espaço à esquerda da coluna da direita para a medida da altura.
  const x0 = tem('superior') ? l + vao * 1.9 : 0;
  let y = 0;
  for (const v of ['lateral-esquerda', 'lateral-direita'] as const) {
    if (!tem(v)) continue;
    por(v, x0, y, c, a);
    y += a + vao;
  }
  const pontas = (['frente', 'traseira'] as const).filter(tem);
  // De cada lado do comprimento, para a coluna ficar alinhada. Sem lateral, uma ao lado da outra.
  const passo = tem('lateral-esquerda') || tem('lateral-direita') ? Math.max(c - l, l + vao) : l + vao * 1.6;
  pontas.forEach((v, i) => por(v, x0 + i * passo, y, l, a));
  if (pontas.length > 0) y += a + vao;
  if (tem('superior')) por('superior', 0, Math.max(0, (y - vao - c) / 2), l, c);

  return [...simbolos.values(), ...nomes, ...cotas(simbolos, medidas)];
}

/** Uma cota para cada medida digitada, presa aos cantos da vista em que ela aparece melhor. */
function cotas(simbolos: ReadonlyMap<Vista, SimboloNoCroqui>, medidas: MedidasDoVeiculo): Cota[] {
  const canto = (s: SimboloNoCroqui, ponto: 'no' | 'ne' | 'so' | 'se') => ({
    x: s.x + (ponto.endsWith('o') ? -s.largura : s.largura) / 2,
    y: s.y + (ponto.startsWith('n') ? -s.altura : s.altura) / 2,
    ancora: { id: s.id, ponto },
  });
  const achar = (...ordem: Vista[]) => ordem.map((v) => simbolos.get(v)).find((s) => s !== undefined);
  const cota = (m: MedidaDoVeiculo, s: SimboloNoCroqui | undefined, a: 'no' | 'so', b: 'no' | 'ne'): Cota[] => {
    const medida = medidas[m];
    if (!s || !medida || medida.tipo === 'calculada') return [];
    // Do lado de fora da vista: à esquerda dela ou acima.
    return [{ id: novoId(), tipo: 'cota', a: canto(s, a), b: canto(s, b), afastamentoMm: 4, medida, mostrar: true, travado: false }];
  };
  const superior = simbolos.get('superior');
  const lateral = achar('lateral-esquerda', 'lateral-direita');
  return [
    ...(superior ? cota('comprimento', superior, 'so', 'no') : cota('comprimento', lateral, 'no', 'ne')),
    ...cota('largura', superior ?? achar('frente', 'traseira'), 'no', 'ne'),
    ...cota('altura', lateral ?? achar('frente', 'traseira'), 'so', 'no'),
  ];
}

