// Liga o uso sem internet no site publicado.
import { create } from 'zustand';

/** Já dá para abrir este site sem internet neste aparelho? */
export const useSemInternet = create<{ pronto: boolean }>()(() => ({ pronto: false }));

const suportado = (): boolean => import.meta.env.PROD && 'serviceWorker' in navigator;

export function ligarUsoSemInternet(): void {
  if (!suportado()) return;
  const ligar = async () => {
    try {
      const registro = await navigator.serviceWorker.register('./sw.js');
      // Esta página já veio na versão nova: a cópia guardada pode ser trocada.
      const trocar = () => registro.waiting?.postMessage(__MARCA__);
      trocar();
      registro.addEventListener('updatefound', () => registro.installing?.addEventListener('statechange', trocar));
      await navigator.serviceWorker.ready;
      useSemInternet.setState({ pronto: true });
    } catch (erro) {
      // Sem isso o site continua funcionando, só que com internet.
      console.warn(erro);
    }
  };
  // Depois do primeiro desenho, para não disputar a internet com ele.
  setTimeout(() => void ligar(), 1500);
}

/** Busca a versão publicada e abre o site de novo. Os croquis não mudam. */
export async function atualizarSite(): Promise<void> {
  if (suportado()) await (await navigator.serviceWorker.getRegistration())?.update().catch(() => undefined);
  location.reload();
}
