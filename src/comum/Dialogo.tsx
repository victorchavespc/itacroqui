// Janela por cima da tela: menu de um croqui ou confirmação. No celular, sobe de baixo.
import { type ReactNode, useEffect, useRef } from 'react';

export function Dialogo({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const janela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = janela.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={janela}
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      // Tocar fora da janela fecha: o fundo escuro faz parte do próprio dialog.
      onClick={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div>
        <h2>{titulo}</h2>
        {children}
      </div>
    </dialog>
  );
}
