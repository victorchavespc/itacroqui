import { unzlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { codigos, type ImagemDoPdf, larguraNoPdf, montarPdf, quebrar } from '../../src/exportacao/pdf.ts';
import { larguraEmAlta } from '../../src/exportacao/png.ts';
import { LARGURA_PX } from '../../src/dominio/escala.ts';
import type { Croqui } from '../../src/dominio/tipos.ts';
import { croquiCom, referencia, triangulacao, vestigio } from './apoio.ts';

const imagem = (largura = 4, altura = 3): ImagemDoPdf => ({ largura, altura, bytes: new Uint8Array(10), filtro: 'DCTDecode' });
const PONTOS = 72 / 25.4;

/** Lê o PDF de volta: confere a lista de objetos e devolve os comandos de cada página. */
function ler(pdf: Uint8Array): { paginas: string[]; tudo: string } {
  const tudo = Buffer.from(pdf).toString('latin1');
  const tabela = Number(/startxref\n(\d+)/.exec(tudo)![1]);
  expect(tudo.slice(tabela, tabela + 4)).toBe('xref');
  const inicios = [...tudo.slice(tabela).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  inicios.forEach((x, i) => expect(tudo.slice(x, x + 12)).toContain(`${i + 1} 0 obj`));
  const paginas = [...tudo.matchAll(/\/Type \/Page [^>]*>>[^/]*\/XObject[^>]*>> >> \/Contents (\d+) 0 R/g)].map((m) => {
    const de = inicios[Number(m[1]) - 1]!;
    const n = Number(/\/Length (\d+)/.exec(tudo.slice(de))![1]);
    const corpo = tudo.indexOf('stream\n', de) + 7;
    return Buffer.from(unzlibSync(pdf.subarray(corpo, corpo + n))).toString('latin1');
  });
  return { paginas, tudo };
}
const hexa = (t: string) => codigos(t).map((c) => c.toString(16).padStart(2, '0')).join('');
const com = (n: number, mudar: Partial<Croqui> = {}) =>
  croquiCom([referencia('A', 0, 0), referencia('B', 4, 0), ...Array.from({ length: n }, (_, i) => ({ ...vestigio(`v${i}`, i + 1), amarracao: triangulacao(2, 3) }))], mudar);

describe('texto do PDF', () => {
  it('acentos têm código próprio, e o que não existe vira interrogação', () => {
    expect(codigos('Ação')).toEqual([0x41, 0xe7, 0xe3, 0x6f]);
    expect(codigos('ã')).toEqual([0xe3]);
    expect(codigos('“1”–😀')).toEqual([0x93, 0x31, 0x94, 0x96, 0x3f]);
  });
  it('a largura é a da Arial, com ou sem acento', () => {
    expect(larguraNoPdf('m', 10)).toBeCloseTo((833 / 1000) * 10 / PONTOS, 9);
    expect(larguraNoPdf('ação', 10)).toBeCloseTo(larguraNoPdf('acao', 10), 9);
    expect(larguraNoPdf('Local', 10, true)).toBeGreaterThan(larguraNoPdf('Local', 10));
  });
  it('quebra entre palavras sem passar da coluna nem perder letra', () => {
    const texto = 'Marca de frenagem na faixa da direita, próxima ao meio-fio, com umapalavraenormequenaocabenestacolunadejeitonenhum';
    const linhas = quebrar(texto, 40, 10);
    expect(linhas.length).toBeGreaterThan(2);
    for (const l of linhas) expect(larguraNoPdf(l, 10)).toBeLessThanOrEqual(40);
    expect(linhas.join('').replaceAll(' ', '')).toBe(texto.replaceAll(' ', ''));
    expect(quebrar('a\nb', 40, 10)).toEqual(['a', 'b']);
  });
});

describe('folha A4', () => {
  it('a imagem entra com 16 cm de largura', () => {
    const { paginas } = ler(montarPdf(com(0), imagem()));
    expect(paginas).toHaveLength(1);
    const [, l, h] = /q ([\d.]+) 0 0 ([\d.]+)/.exec(paginas[0]!)!;
    expect(Number(l)).toBeCloseTo(160 * PONTOS, 2);
    expect(Number(h)).toBeCloseTo(120 * PONTOS, 2);
  });
  it('imagem muito alta encolhe por inteiro, sem deformar', () => {
    const { paginas } = ler(montarPdf(com(0), imagem(2, 5)));
    const [, l, h] = /q ([\d.]+) 0 0 ([\d.]+)/.exec(paginas[0]!)!;
    expect(Number(h) / Number(l)).toBeCloseTo(2.5, 3);
    expect(Number(h)).toBeLessThanOrEqual(257 * PONTOS + 0.01);
  });
  it('leva só os dados preenchidos e a tabela; sem dados, começa na imagem', () => {
    const dados = { ...com(0).dados, municipio: 'Cidade Exemplo' };
    const [folha] = ler(montarPdf(com(1, { dados }), imagem())).paginas;
    expect(folha).toContain(hexa('Município:'));
    expect(folha).toContain(hexa('Cidade Exemplo'));
    expect(folha).not.toContain(hexa('Perito:'));
    expect(folha).toContain(hexa('Vestígio v0'));
    expect(ler(montarPdf(com(0), imagem())).paginas[0]).not.toContain('BT');
  });
  it('tabela comprida continua nas páginas seguintes, com o cabeçalho repetido e nada fora da folha', () => {
    const { paginas } = ler(montarPdf(com(60), imagem()));
    expect(paginas.length).toBeGreaterThan(2);
    for (const [i, p] of paginas.entries()) {
      expect(p).toContain(hexa(`${i + 1} de ${paginas.length}`));
      const ys = [...p.matchAll(/([\d.-]+) Td/g)].map((m) => Number(m[1]));
      expect(Math.min(...ys)).toBeGreaterThan(28);
      if (i > 0) expect(p).toContain(hexa('Descrição'));
    }
    for (let i = 0; i < 60; i++) expect(paginas.filter((p) => p.includes(`<${hexa(`Vestígio v${i}`)}>`))).toHaveLength(1);
  });
  it('o título do arquivo aceita acento', () => {
    const { tudo } = ler(montarPdf(com(0, { titulo: 'Croqui 01: Praça' }), imagem()));
    expect(tudo).toContain('/Title <feff00430072006f0071');
    expect(tudo).toContain('00e70061>');
  });
});

it('alta definição dobra a imagem, sem passar do que o iPhone aguenta', () => {
  expect(larguraEmAlta(0.75)).toBe(2 * LARGURA_PX);
  for (const p of [0.3, 1, 1.4, 3, 8]) {
    const l = larguraEmAlta(p);
    expect(l).toBeGreaterThanOrEqual(LARGURA_PX);
    if (l > LARGURA_PX) expect(l * l * p).toBeLessThanOrEqual(16_000_000);
  }
});
