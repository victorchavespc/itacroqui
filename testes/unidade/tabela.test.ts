// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { tabelaDeVestigios, tabelaEmHtml, tabelaEmTexto } from '../../src/dominio/tabela.ts';
import type { Elemento } from '../../src/dominio/tipos.ts';
import { comodo, croquiCom, referencia, triangulacao, vestigio } from './apoio.ts';

const com = (elementos: Elemento[]) => croquiCom([...comodo(), referencia('A', 0, 0), referencia('B', 4, 0), ...elementos]);
const n = '\u00a0';

describe('tabela de vestígios', () => {
  it('segue a ordem dos números e traz a amarração como foi digitada', () => {
    const c = com([
      { ...vestigio('b', 2), descricao: 'Estojo' },
      { ...vestigio('a', 1), descricao: 'Mancha', amarracao: triangulacao(2.5, 3.1, 0) },
    ]);
    const t = tabelaDeVestigios(c);
    expect(t.linhas).toEqual([
      { numero: 1, descricao: 'Mancha', amarracao: `2,50${n}m de A e 3,10${n}m de B` },
      { numero: 2, descricao: 'Estojo', amarracao: '—' },
    ]);
    expect(t.notas).toEqual(['Pontos fixos: A, Ponto A; B, Ponto B.']);
  });

  it('medida informada leva o asterisco da fonte dela', () => {
    const de = (fonte: string) => ({ tipo: 'informada', valor: 2.5, casas: 1, fonte }) as const;
    const c = com([
      { ...vestigio('a', 1), amarracao: triangulacao(1, 1, 0, { medidas: [de('boletim'), { tipo: 'aferida', valor: 3, casas: 0 }] }) },
      { ...vestigio('b', 2), amarracao: triangulacao(1, 1, 0, { medidas: [de('planta'), de('boletim')] }) },
    ]);
    const t = tabelaDeVestigios(c);
    expect(t.linhas.map((l) => l.amarracao)).toEqual([`2,5${n}m* de A e 3${n}m de B`, `2,5${n}m** de A e 2,5${n}m* de B`]);
    expect(t.notas.slice(1)).toEqual(['* informada, não aferida no local: boletim', '** informada, não aferida no local: planta']);
  });

  it('sem amarração não há nota de ponto fixo', () => {
    expect(tabelaDeVestigios(com([vestigio('a', 1)])).notas).toEqual([]);
  });

  it('em HTML, o que o Perito escreveu não vira código', () => {
    const html = tabelaEmHtml(tabelaDeVestigios(com([{ ...vestigio('a', 1), descricao: 'Faca <12 cm> & "cabo"' }])));
    expect(html).toContain('Faca &lt;12 cm&gt; &amp; &quot;cabo&quot;');
    const pagina = document.createElement('div');
    pagina.innerHTML = html;
    expect([...pagina.querySelectorAll('th')].map((x) => x.textContent)).toEqual(['Nº', 'Descrição', 'Amarração']);
    expect([...pagina.querySelectorAll('td')].map((x) => x.textContent)).toEqual(['1', 'Faca <12 cm> & "cabo"', '—']);
  });

  it('em texto, cada vestígio é uma linha com três colunas', () => {
    const texto = tabelaEmTexto(tabelaDeVestigios(com([{ ...vestigio('a', 1), descricao: 'Mancha\tna\nparede' }])));
    expect(texto.split('\n').map((l) => l.split('\t'))).toEqual([['Nº', 'Descrição', 'Amarração'], ['1', 'Mancha na parede', '—']]);
  });
});
