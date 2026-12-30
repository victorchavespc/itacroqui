// Tabela de vestígios para o Word: nº, descrição e amarração. Só repete o que o Perito digitou.
import { referenciasEmOrdem, textoDaAmarracao } from './amarracao.ts';
import { notaDaFonte } from './medidas.ts';
import type { Croqui, MedidaDaAmarracao } from './tipos.ts';
import { emOrdem } from './vestigios.ts';

export interface TabelaDeVestigios {
  linhas: { numero: number; descricao: string; amarracao: string }[];
  /** Pontos fixos e fontes das medidas informadas, para vir embaixo da tabela. */
  notas: string[];
}

export const TITULOS = ['Nº', 'Descrição', 'Amarração'] as const;

export function tabelaDeVestigios(croqui: Croqui): TabelaDeVestigios {
  const vestigios = emOrdem(croqui.elementos);
  const fontes = [...new Set(vestigios.flatMap((v) => v.amarracao?.medidas.flatMap((m) => (m.tipo === 'informada' ? [m.fonte] : [])) ?? []))];
  const sinal = (m: MedidaDaAmarracao) => (m.tipo === 'informada' ? '*'.repeat(fontes.indexOf(m.fonte) + 1) : '');
  const linhas = vestigios.map((v) => ({
    numero: v.numero,
    descricao: v.descricao || 'Sem descrição',
    amarracao: textoDaAmarracao(croqui.elementos, v, sinal) || '—',
  }));
  const usados = new Set(vestigios.flatMap((v) => v.amarracao?.refs ?? []));
  const pontos = referenciasEmOrdem(croqui.elementos).filter((r) => usados.has(r.id));
  const notas = [
    ...(pontos.length > 0 ? [`Pontos fixos: ${pontos.map((r) => `${r.letra}, ${r.descricao}`).join('; ')}.`] : []),
    ...fontes.map(notaDaFonte),
  ];
  return { linhas, notas };
}

const escapar = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Para colar no Word, que guarda as bordas e o cabeçalho. */
export function tabelaEmHtml({ linhas, notas }: TabelaDeVestigios): string {
  const letra = 'font-family:Arial,sans-serif;font-size:10pt';
  const casa = `border:1px solid #000;padding:3pt 5pt;vertical-align:top;${letra}`;
  const linha = (casas: readonly string[], marca: 'td' | 'th') =>
    `<tr>${casas.map((c, i) => `<${marca} style="${casa};text-align:${i === 0 ? 'center' : 'left'}">${escapar(c)}</${marca}>`).join('')}</tr>`;
  return [
    '<table style="border-collapse:collapse;width:100%">',
    `<thead>${linha(TITULOS, 'th')}</thead>`,
    `<tbody>${linhas.map((l) => linha([String(l.numero), l.descricao, l.amarracao], 'td')).join('')}</tbody>`,
    '</table>',
    ...notas.map((n) => `<p style="margin:3pt 0 0;${letra}">${escapar(n)}</p>`),
  ].join('');
}

/** Para onde não há tabela, como um campo de texto. Colunas separadas por tabulação. */
export function tabelaEmTexto({ linhas, notas }: TabelaDeVestigios): string {
  const semQuebra = (t: string) => t.replace(/\s*[\t\n]\s*/g, ' ');
  return [TITULOS.join('\t'), ...linhas.map((l) => [l.numero, semQuebra(l.descricao), l.amarracao].join('\t')), ...notas].join('\n');
}
