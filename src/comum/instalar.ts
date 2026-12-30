// Convite para pôr o site na Tela de Início. No Android o navegador oferece um botão; no iPhone só existe o
// caminho pelo menu Compartilhar.
import { create } from 'zustand';

interface Convite extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const CHAVE = 'itacroqui:instalar';
const jaDispensou = (): boolean => {
  try {
    return localStorage.getItem(CHAVE) === 'depois';
  } catch {
    return false;
  }
};

export const useInstalar = create<{ convite: Convite | null; dispensado: boolean }>()(() => ({ convite: null, dispensado: jaDispensou() }));

export function esperarConvite(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useInstalar.setState({ convite: e as Convite });
  });
  addEventListener('appinstalled', () => useInstalar.setState({ convite: null }));
}

export async function instalarAgora(): Promise<void> {
  const { convite } = useInstalar.getState();
  if (!convite) return;
  await convite.prompt();
  await convite.userChoice;
  useInstalar.setState({ convite: null });
}

export function dispensar(): void {
  useInstalar.setState({ dispensado: true });
  try {
    localStorage.setItem(CHAVE, 'depois');
  } catch {
    // Sem memória para guardar a escolha, o convite volta na próxima vez.
  }
}
