// Aparência clara ou escura do site. A folha do croqui é sempre branca, como sai no Word.
import { useSyncExternalStore } from 'react';

export type Tema = 'auto' | 'claro' | 'escuro';
const CHAVE = 'tema';
const escuroNoAparelho = matchMedia('(prefers-color-scheme: dark)');
const ouvintes = new Set<() => void>();

function guardado(): Tema {
  try {
    const t = localStorage.getItem(CHAVE);
    return t === 'claro' || t === 'escuro' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

let atual = guardado();

function aplicar(): void {
  const escuro = atual === 'escuro' || (atual === 'auto' && escuroNoAparelho.matches);
  document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#1d2124' : '#fbfcfa');
}

export function ligarTema(): void {
  aplicar();
  escuroNoAparelho.addEventListener('change', aplicar);
}

export function mudarTema(tema: Tema): void {
  atual = tema;
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    // Sem armazenamento, vale só até fechar.
  }
  aplicar();
  ouvintes.forEach((f) => f());
}

export const useTema = (): Tema =>
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => void ouvintes.delete(f);
    },
    () => atual,
  );
