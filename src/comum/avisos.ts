// Recado curto que aparece por alguns segundos, em qualquer tela.
import { create } from 'zustand';

export interface Aviso {
  texto: string;
  erro?: boolean;
  acao?: { nome: string; fazer: () => void };
}

export const useAviso = create<{ aviso: Aviso | null }>()(() => ({ aviso: null }));

let relogio: ReturnType<typeof setTimeout> | undefined;

export function avisar(aviso: Aviso | null): void {
  clearTimeout(relogio);
  useAviso.setState({ aviso });
  if (aviso) relogio = setTimeout(() => useAviso.setState({ aviso: null }), aviso.acao || aviso.erro ? 9000 : 5500);
}
