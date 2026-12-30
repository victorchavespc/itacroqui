// Formas de entregar um arquivo à pessoa: copiar, baixar ou abrir o menu de compartilhar do aparelho.

/** Nome de arquivo a partir do título, sem os caracteres que o Windows recusa. */
export function nomeDeArquivo(titulo: string, extensao: string): string {
  const limpo = titulo
    .replace(/\s*:\s*/g, ' - ')
    .replace(/[\\/*?"<>|\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. -]+$/, '')
    .slice(0, 100)
    .trim();
  return `${limpo || 'Croqui'}.${extensao}`;
}

export function baixar(blob: Blob, nome: string): void {
  const endereco = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = endereco;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  // O Safari ainda está lendo o arquivo quando o clique termina.
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

export const podeCopiarImagem = (): boolean => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

/**
 * Copia a imagem. Recebe a promessa, e não o arquivo pronto, porque o Safari só aceita a cópia iniciada
 * no mesmo instante do toque.
 *
 * O navegador refaz a imagem ao copiar e tira dela os 300 dpi. Por isso o tamanho de quem cola não é garantido,
 * só o de quem insere o arquivo salvo.
 */
export async function copiarImagem(png: Promise<Blob>): Promise<void> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  } catch (erro) {
    // Navegador antigo que não aceita promessa: tenta com o arquivo pronto.
    if (erro instanceof TypeError) await navigator.clipboard.write([new ClipboardItem({ 'image/png': await png })]);
    else throw erro;
  }
}

/** Copia a tabela com as bordas, para o Word, e também em texto, para onde não há tabela. */
export async function copiarTabela(html: string, texto: string): Promise<void> {
  if (podeCopiarImagem()) {
    const parte = (tipo: string, conteudo: string) => ({ [tipo]: new Blob([conteudo], { type: tipo }) });
    await navigator.clipboard.write([new ClipboardItem({ ...parte('text/html', html), ...parte('text/plain', texto) })]);
  } else await navigator.clipboard.writeText(texto);
}

export function podeCompartilhar(tipo: string, nome: string): boolean {
  if (!navigator.canShare) return false;
  return navigator.canShare({ files: [new File([], nome, { type: tipo })] });
}

/** Devolve false se a pessoa desistiu. */
export async function compartilhar(blob: Blob, nome: string): Promise<boolean> {
  try {
    await navigator.share({ files: [new File([blob], nome, { type: blob.type })] });
    return true;
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') return false;
    throw erro;
  }
}
