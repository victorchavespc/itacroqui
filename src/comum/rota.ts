// Endereços das telas, depois do #. O botão de voltar do celular funciona porque cada tela é uma página.
import { useSyncExternalStore } from 'react';

export type Rota =
  | { tela: 'inicio' }
  | { tela: 'novo'; passo: 'tipo' | 'interno' }
  | { tela: 'editor' | 'exportar'; id: string };

export function lerRota(hash: string): Rota {
  const partes = hash.replace(/^#?\/?/, '').split('/').filter(Boolean);
  if (partes[0] === 'novo') return { tela: 'novo', passo: partes[1] === 'interno' ? 'interno' : 'tipo' };
  if (partes[0] === 'croqui' && partes[1]) return { tela: partes[2] === 'exportar' ? 'exportar' : 'editor', id: partes[1] };
  return { tela: 'inicio' };
}

const MUDOU = 'itacroqui:rota';
const passos = (): number => (history.state as { passos?: number } | null)?.passos ?? 0;

/** Vai para outra tela. Com `trocar`, a tela atual sai do caminho de volta. */
export function ir(destino: string, trocar = false): void {
  const estado = { passos: trocar ? passos() : passos() + 1 };
  history[trocar ? 'replaceState' : 'pushState'](estado, '', `#${destino}`);
  dispatchEvent(new Event(MUDOU));
}

/** Volta uma tela. Se o site foi aberto direto nesta, vai para o destino indicado. */
export function voltar(destino: string): void {
  if (passos() > 0) history.back();
  else ir(destino, true);
}

const observar = (ouvinte: () => void) => {
  const eventos = [MUDOU, 'popstate', 'hashchange'];
  eventos.forEach((e) => addEventListener(e, ouvinte));
  return () => eventos.forEach((e) => removeEventListener(e, ouvinte));
};

export const useRota = (): Rota => lerRota(useSyncExternalStore(observar, () => location.hash));
