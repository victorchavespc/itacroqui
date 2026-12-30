// Leitura e escrita de medidas no padrão brasileiro: vírgula decimal e espaço antes da unidade.

export interface MedidaLida {
  /** Em metros. */
  valor: number;
  /** Casas decimais que a pessoa digitou, para devolver o número como ela escreveu. */
  casas: number;
}

export const MAIOR_MEDIDA = 100_000;

/** Lê "4,20", "4.2", "4,20 m" ou "85cm". Devolve null se não for uma medida positiva. */
export function lerMedida(texto: string): MedidaLida | null {
  const limpo = texto.trim().toLowerCase().replace(/\s+/g, '');
  const partes = /^(\d+)(?:[.,](\d*))?(m|cm|mm)?$/.exec(limpo);
  if (!partes) return null;
  const decimais = partes[2] ?? '';
  const numero = Number(`${partes[1]}.${decimais || '0'}`);
  const deslocar = partes[3] === 'cm' ? 2 : partes[3] === 'mm' ? 3 : 0;
  const casas = decimais.length + deslocar;
  const valor = Number((numero / 10 ** deslocar).toFixed(Math.min(casas, 6)));
  if (!(valor > 0) || valor > MAIOR_MEDIDA) return null;
  return { valor, casas: Math.min(casas, 4) };
}

export const escreverNumero = (valor: number, casas = 2): string => valor.toFixed(casas).replace('.', ',');

/** Espaço que não quebra de linha: a unidade nunca se separa do número. */
export const comUnidade = (numero: string, unidade: string): string => `${numero}\u00a0${unidade}`;

export const escreverMedida = (valor: number, casas = 2): string => comUnidade(escreverNumero(valor, casas), 'm');

/** Número sem zeros sobrando: 0,5 em vez de 0,50. */
export function escreverCurto(valor: number): string {
  // O milímetro só aparece em objeto pequeno ou quando é exato, isto é, digitado. No que foi arrastado com o
  // dedo ele não quer dizer nada.
  const exato = Math.abs(valor * 1000 - Math.round(valor * 1000)) < 1e-6;
  return String(Number(valor.toFixed(exato || Math.abs(valor) < 0.1 ? 3 : 2))).replace('.', ',');
}

/** Lê um ângulo em graus, de -360 a 360. */
export function lerGraus(texto: string): number | null {
  const limpo = texto.trim().replace('°', '').replace(',', '.');
  if (!/^-?\d+(\.\d*)?$/.test(limpo)) return null;
  const graus = Number(limpo);
  return Math.abs(graus) <= 360 ? graus : null;
}
