// Arquivo arrastado do computador para dentro do site. Sem isto, o navegador abre a foto no lugar do croqui.
import { avisar } from './avisos.ts';

const temArquivo = (e: DragEvent): boolean => e.dataTransfer?.types.includes('Files') ?? false;

/** Cuida do arquivo que ninguém quis: as telas que sabem o que fazer com ele respondem antes. */
export function segurarArquivoSolto(): void {
  addEventListener('dragover', (e) => temArquivo(e) && e.preventDefault());
  addEventListener('drop', (e) => {
    if (!temArquivo(e) || e.defaultPrevented) return;
    e.preventDefault();
    avisar({ texto: 'Para usar uma foto ou planta, escolha o tipo em Novo croqui e depois "Minha foto ou planta". Arquivo .croqui se abre na tela inicial.' });
  });
}
