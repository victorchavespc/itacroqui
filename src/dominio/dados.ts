// Dados do caso que acompanham o croqui no PDF.
import { CAMPOS_DOS_DADOS, type CampoDosDados, type Dados } from './tipos.ts';

export const NOME_DOS_DADOS: Record<CampoDosDados, string> = {
  referencia: 'Referência',
  data: 'Data do exame',
  local: 'Local',
  municipio: 'Município',
  tempo: 'Tempo',
  luz: 'Luz',
  perito: 'Perito',
};

/** Só o que foi preenchido, na ordem da folha. */
export const dadosPreenchidos = (dados: Dados): { nome: string; valor: string }[] =>
  CAMPOS_DOS_DADOS.filter((c) => dados[c].trim()).map((c) => ({ nome: NOME_DOS_DADOS[c], valor: dados[c].trim() }));

const semAcento = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Procura todas as palavras digitadas no título e nos dados do caso. */
export function combina(texto: string, busca: string): boolean {
  const onde = semAcento(texto);
  return semAcento(busca)
    .split(/\s+/)
    .every((palavra) => onde.includes(palavra));
}

/** Texto onde a busca da tela inicial procura. */
export const textoDaBusca = (titulo: string, dados?: Dados): string => (dados ? [titulo, dados.referencia, dados.municipio, dados.local].filter(Boolean).join(' ') : titulo);
