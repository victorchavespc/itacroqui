import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { nomeDeArquivo } from '../../src/exportacao/entrega.ts';
import { blocosDoPng, comResolucao, crc32 } from '../../src/exportacao/png.ts';
import { DPI, LARGURA_MM, LARGURA_PX } from '../../src/dominio/escala.ts';
import { partesDoTitulo, quebrar } from '../../src/desenho/rodape.ts';

function bloco(tipo: string, dados: Uint8Array): Uint8Array {
  const b = new Uint8Array(dados.length + 12);
  const v = new DataView(b.buffer);
  v.setUint32(0, dados.length);
  b.set(new TextEncoder().encode(tipo), 4);
  b.set(dados, 8);
  v.setUint32(dados.length + 8, crc32(b.subarray(4, dados.length + 8)));
  return b;
}
/** PNG de 1 ponto, montado aqui para não depender de navegador. */
function png(...extras: Uint8Array[]): Uint8Array {
  const cabecalho = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]);
  const partes = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    ...extras,
    bloco('IDAT', new Uint8Array(deflateSync(Buffer.from([0, 255])))),
    bloco('IEND', new Uint8Array()),
  ];
  return new Uint8Array(Buffer.concat(partes));
}

describe('PNG a 300 dpi', () => {
  it('confere a verificação padrão', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('grava 11811 pontos por metro antes dos dados da imagem', () => {
    const saida = comResolucao(png(), DPI);
    const blocos = blocosDoPng(saida);
    expect(blocos.map((b) => b.tipo)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND']);
    const v = new DataView(saida.buffer, blocos[1]!.inicio);
    expect([v.getUint32(8), v.getUint32(12), v.getUint8(16)]).toEqual([11811, 11811, 1]);
    expect(v.getUint32(17)).toBe(crc32(saida.subarray(blocos[1]!.inicio + 4, blocos[1]!.inicio + 17)));
  });

  it('no Word, a largura dá 16 cm', () => {
    expect((LARGURA_PX / 11811) * 1000).toBeCloseTo(LARGURA_MM, 0);
  });

  it('troca a resolução que já existir', () => {
    const errada = bloco('pHYs', new Uint8Array([0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1]));
    expect(blocosDoPng(comResolucao(png(errada), DPI)).filter((b) => b.tipo === 'pHYs')).toHaveLength(1);
  });

  it('recusa o que não é PNG', () => {
    expect(() => comResolucao(new Uint8Array([1, 2, 3]), DPI)).toThrow();
  });
});

describe('nome do arquivo', () => {
  it.each([
    ['Croqui 01: Planta baixa do quarto', 'Croqui 01 - Planta baixa do quarto.png'],
    ['a/b\\c*?"<>|d', 'a b c d.png'],
    ['  ', 'Croqui.png'],
    ['Croqui 01:', 'Croqui 01.png'],
    ['x'.repeat(300), `${'x'.repeat(100)}.png`],
  ])('%j', (titulo, nome) => {
    expect(nomeDeArquivo(titulo, 'png')).toBe(nome);
  });
});

describe('rodapé', () => {
  const medir = (t: string) => t.length;
  it('quebra o texto sem perder nenhuma palavra', () => {
    const texto = 'Mancha de coloração avermelhada na soleira da porta';
    const linhas = quebrar(texto, 18, medir);
    expect(linhas.every((l) => l.length <= 18)).toBe(true);
    expect(linhas.join(' ')).toBe(texto);
    expect(quebrar('a'.repeat(25), 10, medir).join('')).toBe('a'.repeat(25));
    expect(quebrar('', 10, medir)).toEqual([]);
  });

  it('põe só "Croqui 01:" em negrito', () => {
    expect(partesDoTitulo('Croqui 01: Planta baixa')).toEqual([{ texto: 'Croqui 01:', peso: 700 }, { texto: 'Planta baixa', peso: 500 }]);
    expect(partesDoTitulo('Planta: térreo')).toEqual([{ texto: 'Planta: térreo', peso: 500 }]);
  });
});
