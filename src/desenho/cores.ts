export const TINTA = '#15181b';
export const AMARELO = '#ffd21f';
export const COR_DA_PAREDE = '#33383d';
export const CINZA_CLARO = '#e6e7e6';
export const ASFALTO = '#e3e5e3';
export const ACOSTAMENTO = '#f2f3f1';
/** Linhas de amarração: presentes, mas atrás dos vestígios. */
export const COR_DA_AMARRACAO = '#565c62';

export const COR_DA_LINHA = { preto: TINTA, cinza: '#7b8187', vermelho: '#c0231c', azul: '#0a57d6' } as const;

/** Cor equivalente em tons de cinza. O amarelo dos marcadores vira branco, para o número ficar legível. */
export function semCor(cor: string): string {
  if (cor === AMARELO) return '#ffffff';
  const curto = /^#([\da-f])([\da-f])([\da-f])$/i.exec(cor);
  const hex = curto ? `#${curto.slice(1).map((c) => c + c).join('')}` : cor;
  const partes = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (!partes) return cor;
  const [r, g, b] = partes.slice(1).map((c) => parseInt(c, 16)) as [number, number, number];
  const tom = Math.round(0.299 * r + 0.587 * g + 0.114 * b).toString(16).padStart(2, '0');
  return `#${tom}${tom}${tom}`;
}
