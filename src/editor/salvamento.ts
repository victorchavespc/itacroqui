// Salvamento automático no próprio aparelho, pouco depois de cada mudança.
import { create } from 'zustand';
import { avisar } from '../comum/avisos.ts';
import { pedirPermanencia, salvarCroqui } from '../armazenamento/croquis.ts';
import { folhaEmCanvas } from '../desenho/folha.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { useEditor } from './estado.ts';

const ESPERA = 600;

export const useSalvamento = create<{ situacao: 'salvo' | 'salvando' | 'erro' }>()(() => ({ situacao: 'salvo' }));

let pendente: Croqui | null = null;
let relogio: ReturnType<typeof setTimeout> | undefined;
let emCurso: Promise<void> = Promise.resolve();
let pediu = false;

export function miniatura(croqui: Croqui): string | null {
  try {
    return folhaEmCanvas(croqui, 280).toDataURL('image/png');
  } catch {
    return null;
  }
}

async function gravarPendente(comMiniatura: boolean): Promise<void> {
  const croqui = pendente;
  pendente = null;
  if (!croqui) return;
  try {
    await salvarCroqui(croqui, comMiniatura ? miniatura(croqui) : null);
    if (!pendente) useSalvamento.setState({ situacao: 'salvo' });
    if (!pediu) {
      pediu = true;
      void pedirPermanencia();
    }
  } catch (erro) {
    console.error(erro);
    pendente ??= croqui;
    useSalvamento.setState({ situacao: 'erro' });
    avisar({ texto: 'Não consegui salvar neste aparelho. Em Exportar, salve o arquivo .croqui para não perder o trabalho.', erro: true });
  }
}

/** Grava já o que estiver esperando. */
export function salvarAgora(comMiniatura = true): Promise<void> {
  clearTimeout(relogio);
  emCurso = emCurso.then(() => gravarPendente(comMiniatura));
  return emCurso;
}

function agendar(croqui: Croqui): void {
  pendente = croqui;
  if (useSalvamento.getState().situacao === 'salvo') useSalvamento.setState({ situacao: 'salvando' });
  clearTimeout(relogio);
  relogio = setTimeout(() => void salvarAgora(), ESPERA);
}

/** Liga o salvamento enquanto o editor estiver aberto. */
export function ligarSalvamento(): () => void {
  const parar = useEditor.subscribe((s, antes) => {
    if (s.croqui && antes.croqui && s.croqui !== antes.croqui && s.croqui.id === antes.croqui.id) agendar(s.croqui);
  });
  // Ao trocar de aplicativo o celular pode encerrar a página sem aviso; por isso salva na hora.
  const sair = () => {
    if (document.visibilityState !== 'hidden') return;
    const campo = document.activeElement;
    if (campo instanceof HTMLElement && campo.matches('input, textarea')) campo.blur();
    if (pendente) void salvarAgora(false);
  };
  const fechar = () => void (pendente && salvarAgora(false));
  document.addEventListener('visibilitychange', sair);
  addEventListener('pagehide', fechar);
  return () => {
    parar();
    document.removeEventListener('visibilitychange', sair);
    removeEventListener('pagehide', fechar);
    void salvarAgora();
  };
}
