import { deflateSync } from 'node:zlib';

/** PNG cinza com um texto de localização embutido, como o que alguns aparelhos gravam. */
export function png(largura: number, altura: number): Buffer {
  const tabela = Array.from({ length: 256 }, (_, n) => Array.from({ length: 8 }).reduce<number>((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n) >>> 0);
  const crc = (b: Buffer) => (b.reduce((c, x) => tabela[(c ^ x) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const bloco = (tipo: string, dados: Buffer) => {
    const corpo = Buffer.concat([Buffer.from(tipo), dados]);
    const [tamanho, fim] = [Buffer.alloc(4), Buffer.alloc(4)];
    tamanho.writeUInt32BE(dados.length);
    fim.writeUInt32BE(crc(corpo));
    return Buffer.concat([tamanho, corpo, fim]);
  };
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(largura, 0);
  cabecalho.writeUInt32BE(altura, 4);
  cabecalho.set([8, 0, 0, 0, 0], 8);
  const linhas = Buffer.alloc((largura + 1) * altura, 200);
  for (let y = 0; y < altura; y++) linhas[y * (largura + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('tEXt', Buffer.from('Localizacao\0LUGAR-SECRETO')),
    bloco('IDAT', deflateSync(linhas)),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}
