// Tamanho útil da tela. No iPhone o teclado cobre a página em vez de encolhê-la; estas variáveis do CSS
// acompanham a parte que sobra à vista.
import { useSyncExternalStore } from 'react';
import { CONSULTA_LARGA } from '../editor/vista.ts';

export function acompanharTela(): void {
  const raiz = document.documentElement;
  const vv = window.visualViewport;
  const medir = () => {
    const altura = vv ? vv.height * vv.scale : innerHeight;
    const digitando = document.activeElement?.matches('input:not([type=checkbox], [type=radio]), textarea') ?? false;
    raiz.style.setProperty('--altura', `${Math.round(altura)}px`);
    raiz.style.setProperty('--topo', `${Math.round(vv && vv.scale === 1 ? vv.offsetTop : 0)}px`);
    raiz.classList.toggle('teclado', digitando && altura < innerHeight * 0.78);
  };
  // O teclado encolhe a gaveta, e as setas dele pulam para campos mais abaixo: o campo em uso continua à vista. Botão
  // apertado com mouse ou dedo não é `:focus-visible`: rolar ali tiraria o botão de baixo do dedo.
  const mostrarCampo = () => {
    medir();
    const campo = document.querySelector<HTMLElement>('.conteudo :focus-visible');
    rolarAte(campo?.closest<HTMLElement>('.campo, label') ?? campo);
  };
  medir();
  vv?.addEventListener('resize', mostrarCampo);
  vv?.addEventListener('scroll', medir);
  addEventListener('resize', medir);
  addEventListener('focusin', () => setTimeout(mostrarCampo, 60));
  addEventListener('focusout', () => setTimeout(medir, 60));
}

/** Tocar fora de um campo confirma o que foi digitado antes de qualquer outra coisa acontecer. */
export function confirmarAoTocarFora(): void {
  const confirmar = (e: PointerEvent) => {
    const ativo = document.activeElement;
    if (ativo instanceof HTMLElement && ativo.matches('input, textarea') && !(e.target as Element).closest('.campo, .busca')) ativo.blur();
  };
  document.addEventListener('pointerdown', confirmar, { capture: true });
}

const consulta = matchMedia(CONSULTA_LARGA);
const observar = (ouvinte: () => void) => {
  consulta.addEventListener('change', ouvinte);
  return () => consulta.removeEventListener('change', ouvinte);
};

/** Cabem a barra e o painel ao lado do desenho? */
export const useTelaLarga = (): boolean => useSyncExternalStore(observar, () => consulta.matches);

/** iPhone ou iPad, que instalam pelo menu Compartilhar e não por um botão. */
export const ehIphone = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const instalado = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Rola só a gaveta ou a coluna, até o elemento aparecer. `scrollIntoView` rolaria também o que está em volta dela, e o
 * desenho sairia da tela.
 */
export function rolarAte(el: HTMLElement | null, noTopo = false): void {
  const caixa = el?.closest<HTMLElement>('.conteudo');
  if (!el || !caixa) return;
  const [e, c] = [el.getBoundingClientRect(), caixa.getBoundingClientRect()];
  if (noTopo || e.top < c.top) caixa.scrollTop += e.top - c.top - 4;
  else if (e.bottom > c.bottom) caixa.scrollTop += Math.min(e.bottom - c.bottom + 10, e.top - c.top);
}
