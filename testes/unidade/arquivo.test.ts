import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ArquivoInvalido, criarArquivo, lerArquivo, semConflito } from '../../src/armazenamento/arquivo.ts';
import { proximoTitulo } from '../../src/armazenamento/croquis.ts';
import { MAIOR_TITULO } from '../../src/dominio/tipos.ts';
import { aferida, comodo, cota, croquiCom, informada, vestigio } from './apoio.ts';

const croqui = croquiCom(
  [...comodo().map((w) => (w.id === 'norte' ? { ...w, medida: aferida(4.375, 3) } : w)), vestigio('v', 7, 1.23456, 2, 'estojo'), cota('c', 0, 0, 1, 1, informada(1.4, 'manual'))],
  { emEscala: true, numeracaoTravada: true },
);
const foto = { id: 'foto1', bytes: new Uint8Array([1, 2, 3, 250]).buffer, tipo: 'image/jpeg', largura: 10, altura: 20 };

describe('arquivo .croqui', () => {
  it('é um zip com croqui.json e a pasta imagens', async () => {
    const blob = criarArquivo([{ croqui, fotos: [foto] }]);
    expect(Object.keys(unzipSync(new Uint8Array(await blob.arrayBuffer()))).sort()).toEqual(['croqui.json', 'imagens/foto1.jpg']);
  });

  it('salvar e abrir devolve o mesmo croqui, com as medidas intactas', async () => {
    const [lido] = (await lerArquivo(criarArquivo([{ croqui, fotos: [foto] }]))).itens;
    expect(lido!.croqui).toEqual(croqui);
    expect(lido!.fotos[0]).toMatchObject({ id: 'foto1', tipo: 'image/jpeg' });
    expect(new Uint8Array(lido!.fotos[0]!.bytes)).toEqual(new Uint8Array(foto.bytes));
  });

  it('guarda vários croquis no mesmo backup, cada um com as suas fotos', async () => {
    const outro = { ...croqui, id: 'outro', titulo: 'Croqui 02: Outro' };
    const { itens, danificados } = await lerArquivo(criarArquivo([{ croqui, fotos: [foto] }, { croqui: outro, fotos: [] }]));
    expect(itens.map((i) => [i.croqui.titulo, i.fotos.length])).toEqual([[croqui.titulo, 1], ['Croqui 02: Outro', 0]]);
    expect(danificados).toBe(0);
  });

  it('croqui danificado no meio do backup não impede de recuperar os outros', async () => {
    const ruim = { ...croqui, id: 'ruim', folha: { ...croqui.folha, largura: Number.NaN } };
    const outro = { ...croqui, id: 'outro' };
    const { itens, danificados } = await lerArquivo(criarArquivo([croqui, ruim, outro].map((c) => ({ croqui: c, fotos: [] }))));
    expect(itens.map((i) => i.croqui.id)).toEqual([croqui.id, 'outro']);
    expect(danificados).toBe(1);
  });

  it('não substitui um croqui que já existe', () => {
    expect(semConflito({ croqui, fotos: [] }, new Set([croqui.id])).croqui.id).not.toBe(croqui.id);
    expect(semConflito({ croqui, fotos: [] }, new Set()).croqui.id).toBe(croqui.id);
  });

  const pacote = (json: string) => new Blob([zipSync({ 'croqui.json': strToU8(json) }) as Uint8Array<ArrayBuffer>]);
  it.each([
    ['arquivo que não é zip', new Blob(['oi'])],
    ['zip sem croqui', new Blob([zipSync({ 'a.txt': strToU8('a') }) as Uint8Array<ArrayBuffer>])],
    ['texto quebrado', pacote('{')],
    ['sem versão', pacote('{}')],
    ['campos errados', pacote(JSON.stringify({ ...croqui, elementos: [{ tipo: 'parede' }] }))],
    ['versão futura', pacote(JSON.stringify({ ...croqui, versao: 99 }))],
  ])('recusa com aviso: %s', async (_, blob) => {
    await expect(lerArquivo(blob)).rejects.toBeInstanceOf(ArquivoInvalido);
  });

  it('ignora caminhos estranhos dentro do zip', async () => {
    const blob = new Blob([
      zipSync({ 'croqui.json': strToU8(JSON.stringify(croqui)), 'imagens/../../x.jpg': strToU8('x'), 'imagens/a.svg': strToU8('x') }) as Uint8Array<ArrayBuffer>,
    ]);
    expect((await lerArquivo(blob)).itens[0]!.fotos).toEqual([]);
  });
});

it('numera o próximo croqui', () => {
  expect(proximoTitulo('Planta baixa do quarto', [])).toBe('Croqui 01: Planta baixa do quarto');
  expect(proximoTitulo('Croqui 01: Quarto', ['Croqui 01: Quarto', 'Croqui 09: Sala'])).toBe('Croqui 10: Quarto');
  expect(proximoTitulo('Sala', ['sem número'])).toBe('Croqui 01: Sala');
  // Título maior que o limite não abriria de volta no arquivo .croqui.
  expect(proximoTitulo('a'.repeat(MAIOR_TITULO), [])).toHaveLength(MAIOR_TITULO);
});
