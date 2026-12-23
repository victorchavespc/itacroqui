// Foto ou planta enviada pelo Perito. O croqui guarda uma cópia reduzida e refeita ponto a ponto: assim
// ficam de fora o local (GPS), o aparelho e a data gravados pela câmera.
import { abrirImagem } from '../desenho/imagens.ts';
import { novoId } from '../dominio/croqui.ts';
import type { FotoGuardada } from './banco.ts';
import { lerFoto } from './croquis.ts';

const MAIOR_LADO = 2400;

export async function prepararFoto(arquivo: Blob): Promise<FotoGuardada> {
  const endereco = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = endereco;
    await img.decode().catch(() => {
      throw new Error('Não consegui abrir essa imagem. Envie uma foto em JPG ou PNG.');
    });
    const escala = Math.min(1, MAIOR_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
    tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    const blob = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, 'image/jpeg', 0.88));
    if (!blob) throw new Error('Não consegui preparar essa imagem.');
    return { id: novoId(), bytes: await blob.arrayBuffer(), tipo: 'image/jpeg', largura: tela.width, altura: tela.height };
  } finally {
    URL.revokeObjectURL(endereco);
  }
}

/** Abre as fotos do croqui para poderem ser desenhadas. */
export async function abrirFotos(ids: readonly string[]): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      const foto = await lerFoto(id);
      if (!foto) return;
      const endereco = URL.createObjectURL(new Blob([foto.bytes], { type: foto.tipo }));
      await abrirImagem(id, endereco);
      URL.revokeObjectURL(endereco);
    }),
  );
}
