// Com internet ruim, um arquivo do site pode não chegar. Sem a folha de estilo o desenho nem aparece.

const TENTATIVAS = 3;
const chegou = (): boolean => getComputedStyle(document.documentElement).getPropertyValue('--tinta') !== '';

/** Pede de novo a folha de estilo que falhou. Devolve se o site está inteiro. */
export async function garantirEstilo(): Promise<boolean> {
  for (let vez = 0; vez < TENTATIVAS && !chegou(); vez++) {
    if (vez > 0) await new Promise((pronto) => setTimeout(pronto, 1000));
    const folha = document.querySelector<HTMLLinkElement>('link[rel=stylesheet]');
    if (!folha) break;
    const outra = folha.cloneNode() as HTMLLinkElement;
    await new Promise((pronto) => {
      outra.onload = outra.onerror = pronto;
      folha.replaceWith(outra);
    });
  }
  return chegou();
}
