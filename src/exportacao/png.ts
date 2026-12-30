// PNG com a resolução gravada no arquivo. Sem isso o Word supõe 96 pontos por polegada e a imagem entra com
// três vezes o tamanho certo.
import { DPI, LARGURA_MM, LARGURA_PX } from '../dominio/escala.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { folhaEmCanvas, proporcaoDaFolha } from '../desenho/folha.ts';

const ASSINATURA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const TABELA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(dados: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of dados) c = TABELA[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface BlocoPng {
  tipo: string;
  inicio: number;
  /** Tamanho total, com cabeçalho e verificação. */
  tamanho: number;
}

export function blocosDoPng(png: Uint8Array): BlocoPng[] {
  if (!ASSINATURA.every((b, i) => png[i] === b)) throw new Error('não é um PNG');
  const vista = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const blocos: BlocoPng[] = [];
  for (let i = 8; i + 12 <= png.length; ) {
    const tamanho = vista.getUint32(i) + 12;
    blocos.push({ tipo: String.fromCharCode(...png.subarray(i + 4, i + 8)), inicio: i, tamanho });
    i += tamanho;
  }
  return blocos;
}

/** Grava a resolução (bloco pHYs) logo depois do cabeçalho, no lugar de qualquer outra que exista. */
export function comResolucao(png: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const blocos = blocosDoPng(png);
  const porMetro = Math.round(dpi / 0.0254);
  const bloco = new Uint8Array(21);
  const vista = new DataView(bloco.buffer);
  vista.setUint32(0, 9);
  bloco.set([0x70, 0x48, 0x59, 0x73], 4);
  vista.setUint32(8, porMetro);
  vista.setUint32(12, porMetro);
  bloco[16] = 1;
  vista.setUint32(17, crc32(bloco.subarray(4, 17)));

  const partes: Uint8Array[] = [png.subarray(0, 8)];
  for (const b of blocos) {
    if (b.tipo !== 'pHYs') partes.push(png.subarray(b.inicio, b.inicio + b.tamanho));
    if (b.tipo === 'IHDR') partes.push(bloco);
  }
  const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    saida.set(p, i);
    i += p.length;
  }
  return saida;
}

/** O iPhone não abre canvas com mais pontos que isto. */
const MAIS_PONTOS = 16_000_000;

/** Largura em pontos da imagem em alta definição: o dobro da comum, ou o que o aparelho aguentar. */
export const larguraEmAlta = (proporcao: number): number => Math.floor(Math.min(2 * LARGURA_PX, Math.max(LARGURA_PX, Math.sqrt(MAIS_PONTOS / proporcao))));

/** A imagem entra no Word sempre com 16 cm. Em alta definição ela só tem mais pontos. */
export async function gerarPng(croqui: Croqui, { alta = false, transparente = croqui.saida.transparente }: { alta?: boolean; transparente?: boolean } = {}): Promise<Blob> {
  const largura = alta ? larguraEmAlta(proporcaoDaFolha(croqui)) : LARGURA_PX;
  const tela = folhaEmCanvas(croqui, largura, { transparente });
  const blob = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, 'image/png'));
  // Libera a memória na hora; no iPhone ela é pouca.
  tela.width = tela.height = 0;
  if (!blob) throw new Error('o navegador não conseguiu gerar a imagem');
  const dpi = alta ? (largura * 25.4) / LARGURA_MM : DPI;
  const bytes = comResolucao(new Uint8Array(await blob.arrayBuffer()), dpi);
  return new Blob([bytes], { type: 'image/png' });
}
