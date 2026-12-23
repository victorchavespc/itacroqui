// Imagens já abertas, prontas para o canvas: fotos do croqui e símbolos que não são em traços.
type Imagem = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const abertas = new Map<string, Imagem>();
const abrindo = new Map<string, Promise<void>>();
const cinzas = new Map<string, HTMLCanvasElement>();
const ouvintes = new Set<() => void>();

/** Avisa quando uma imagem termina de abrir, para a tela ser desenhada de novo. */
export function aoAbrirImagem(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

export function abrirImagem(chave: string, endereco: string): Promise<void> {
  if (abertas.has(chave)) return Promise.resolve();
  let espera = abrindo.get(chave);
  if (!espera) {
    espera = new Promise<void>((pronto) => {
      const img = new Image();
      img.onload = () => {
        abertas.set(chave, img);
        pronto();
        ouvintes.forEach((o) => o());
      };
      img.onerror = () => pronto();
      img.src = endereco;
    });
    abrindo.set(chave, espera);
  }
  return espera;
}

export function esquecerImagem(chave: string): void {
  abertas.delete(chave);
  abrindo.delete(chave);
  cinzas.delete(chave);
}

export function imagemAberta(chave: string, pretoBranco: boolean): Imagem | null {
  const img = abertas.get(chave);
  if (!img || !pretoBranco) return img ?? null;
  let cinza = cinzas.get(chave);
  if (!cinza) {
    cinza = emCinza(img);
    cinzas.set(chave, cinza);
  }
  return cinza;
}

// Ponto a ponto, porque o Safari não aceita filtro de cor no canvas.
function emCinza(img: Imagem): HTMLCanvasElement {
  const tela = document.createElement('canvas');
  tela.width = 'naturalWidth' in img ? img.naturalWidth || 800 : img.width;
  tela.height = 'naturalHeight' in img ? img.naturalHeight || 800 : img.height;
  const ctx = tela.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, tela.width, tela.height);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height);
  const d = dados.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
  ctx.putImageData(dados, 0, 0);
  return tela;
}
