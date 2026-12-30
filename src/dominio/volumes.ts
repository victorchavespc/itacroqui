// O que ganha altura na vista em 3D. As alturas são ilustrativas: ninguém as mediu, e a tela e a foto dizem isso.
import { distancia, girar, type Ponto, soma } from './geometria.ts';
import type { Abertura, EstiloDaLinha, Parede, SimboloNoCroqui } from './tipos.ts';

export const ALTURA_DA_PAREDE = 2.7;
/** Paredes cortadas, para se ver dentro dos cômodos. */
export const PAREDE_BAIXA = 1.05;
const TOPO_DA_PORTA = 2.1;
const PEITORIL: Record<string, readonly [number, number]> = { janela: [1.1, 2.1], basculante: [1.6, 2.1] };

export const ALTURA_DA_LINHA: Partial<Record<EstiloDaLinha, number>> = { muro: 2.2, cerca: 1.4, defensa: 0.75 };

/** Trecho cheio de parede: do começo ao fim, em metros a partir do ponto a, e da base ao topo. */
export interface TrechoDeParede {
  de: number;
  ate: number;
  base: number;
  topo: number;
}

/** Divide a parede nas portas e janelas. */
export function trechosDaParede(w: Parede, aberturas: readonly Abertura[], altura: number): TrechoDeParede[] {
  const total = distancia(w.a, w.b);
  const saida: TrechoDeParede[] = [];
  const por = (de: number, ate: number, base: number, topo: number) => {
    if (ate - de > 1e-3 && topo - base > 1e-3) saida.push({ de, ate, base, topo });
  };
  let onde = 0;
  for (const x of aberturas.filter((e) => e.parede === w.id).sort((p, q) => p.posicao - q.posicao)) {
    const de = Math.max(onde, x.posicao - x.largura / 2);
    const ate = Math.min(total, x.posicao + x.largura / 2);
    if (ate <= de) continue;
    por(onde, de, 0, altura);
    const [peitoril, topo] = PEITORIL[x.simbolo] ?? [0, TOPO_DA_PORTA];
    por(de, ate, 0, Math.min(peitoril, altura));
    por(de, ate, topo, altura);
    onde = ate;
  }
  por(onde, total, 0, altura);
  return saida;
}

/** Posição de um veículo, tirada do nome do símbolo escolhido. */
export type Posicao = 'em-pe' | 'lado-direito' | 'lado-esquerdo' | 'capotado';

export interface VeiculoNoCroqui {
  familia: string;
  posicao: Posicao;
  ocupantes: number;
}

const FAMILIAS = ['carro', 'hatch', 'suv', 'picape', 'viatura', 'ambulancia', 'moto', 'bicicleta', 'caminhao', 'onibus', 'carreta'];

/** Null quando o símbolo não é um veículo visto de cima. */
export function veiculoDoSimbolo(id: string): VeiculoNoCroqui | null {
  const [, familia = '', como = '', n] = /^([a-z]+)-(superior|tombado-direito|tombado-esquerdo|capotado)(?:-(\d))?$/.exec(id) ?? [];
  if (!FAMILIAS.includes(familia)) return null;
  const posicao: Posicao = como === 'tombado-direito' ? 'lado-direito' : como === 'tombado-esquerdo' ? 'lado-esquerdo' : como === 'capotado' ? 'capotado' : 'em-pe';
  return { familia, posicao, ocupantes: Number(n ?? 0) };
}

/** Altura dos olhos de quem dirige, distância do centro para a frente e para a esquerda, em relação ao tamanho. */
const BANCO: Record<string, readonly [number, number, number]> = {
  carro: [1.15, 0.03, 0.22],
  hatch: [1.17, 0.02, 0.22],
  suv: [1.35, 0.03, 0.22],
  viatura: [1.35, 0.03, 0.22],
  picape: [1.4, 0.1, 0.22],
  ambulancia: [1.65, 0.22, 0.24],
  caminhao: [2.2, 0.42, 0.26],
  carreta: [2.4, 0.45, 0.26],
  onibus: [2.1, 0.44, 0.24],
  moto: [1.45, -0.05, 0],
  bicicleta: [1.5, -0.05, 0],
};

export interface PontoDeVista {
  onde: Ponto;
  altura: number;
  /** Graus no sentido do relógio, a partir do alto da folha. */
  giro: number;
}

/** De onde se vê sentado no lugar de quem dirige, com o veículo parado onde o Perito o pôs. */
export function lugarDoMotorista(e: Pick<SimboloNoCroqui, 'simbolo' | 'x' | 'y' | 'giro' | 'largura' | 'altura' | 'espelhar'>): PontoDeVista | null {
  const v = veiculoDoSimbolo(e.simbolo);
  const banco = v && v.posicao === 'em-pe' ? BANCO[v.familia] : undefined;
  if (!banco) return null;
  const [altura, frente, esquerda] = banco;
  const local = { x: -esquerda * e.largura * (e.espelhar ? -1 : 1), y: -frente * e.altura };
  return { onde: soma(girar(local, e.giro), e), altura, giro: e.giro };
}
