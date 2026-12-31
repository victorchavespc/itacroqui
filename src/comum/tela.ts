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
    const foco = document.querySelector<HTMLElement>('.conteudo :focus-visible, .tela :focus-visible');
    const campo = foco?.closest<HTMLElement>('.campo, label') ?? foco;
    rolarAte(campo);
    if (campo && raiz.classList.contains('teclado')) mostrarBotaoDepoisDe(campo);
  };
  // Enquanto o teclado sobe, o iPhone também rola a gaveta por conta própria, às vezes por último, e o campo fica cortado. Por
  // isso o lugar é conferido outra vez quando tudo para, a não ser que o dedo já tenha assumido.
  let conferir: ReturnType<typeof setTimeout> | undefined;
  let mexeu = false;
  const conferirDepois = () => {
    clearTimeout(conferir);
    if (!mexeu) conferir = setTimeout(mostrarCampo, 250);
  };
  const assumir = () => {
    mexeu = true;
    clearTimeout(conferir);
  };
  medir();
  vv?.addEventListener('resize', () => {
    mostrarCampo();
    conferirDepois();
  });
  vv?.addEventListener('scroll', () => {
    medir();
    conferirDepois();
  });
  addEventListener('resize', medir);
  addEventListener('focusin', () => {
    mexeu = false;
    setTimeout(mostrarCampo, 60);
    conferirDepois();
  });
  addEventListener('focusout', () => setTimeout(medir, 60));
  document.addEventListener('scroll', () => raiz.classList.contains('teclado') && conferirDepois(), { capture: true, passive: true });
  for (const tipo of ['pointerdown', 'wheel']) document.addEventListener(tipo, assumir, { capture: true, passive: true });
}

/**
 * Tocar fora de um campo confirma o que foi digitado antes de qualquer outra coisa acontecer. Confirmar fecha o teclado do
 * iPhone, e a página desce: feito com o dedo ainda no botão, o clique cairia noutro lugar. Por isso o botão espera o clique, e
 * só o desenho, que responde ao encostar, confirma na hora.
 */
export function confirmarAoTocarFora(): void {
  const confirmar = (e: Event) => {
    const alvo = e.target as Element;
    if (e.type === 'pointerdown' && !alvo.closest('canvas, .mesa')) return;
    if (e.type === 'pointerup' && alvo.closest('button, a, label, summary, select, [role=switch]')) return;
    const ativo = document.activeElement;
    if (ativo instanceof HTMLElement && ativo.matches('input, textarea') && !alvo.closest('.campo, .busca')) ativo.blur();
  };
  for (const tipo of ['pointerdown', 'pointerup', 'click']) document.addEventListener(tipo, confirmar, { capture: true });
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

/** Área que rola em volta do elemento, sem o cabeçalho que fica parado no alto dela. */
function areaDe(el: HTMLElement): { caixa: HTMLElement; topo: number; fundo: number } | null {
  const caixa = el.closest<HTMLElement>('.conteudo, .tela');
  if (!caixa) return null;
  const { top, bottom } = caixa.getBoundingClientRect();
  return { caixa, topo: top + (caixa.querySelector<HTMLElement>(':scope > .topo')?.offsetHeight ?? 0), fundo: bottom };
}

/**
 * Com o teclado aberto, a barrinha de endereço do iPhone encosta no fim da página e engole o toque num botão cortado ali.
 * Se o botão que vem depois do campo cabe junto com ele, aparece inteiro.
 */
function mostrarBotaoDepoisDe(campo: HTMLElement): void {
  const area = areaDe(campo);
  const c = campo.getBoundingClientRect();
  const botao = [...(area?.caixa.querySelectorAll<HTMLElement>('.principal') ?? [])].find((b) => b.getBoundingClientRect().top >= c.bottom);
  if (area && botao && botao.getBoundingClientRect().bottom + 10 - c.top <= area.fundo - area.topo) rolarAte(botao);
}

/**
 * Rola só a gaveta, a coluna ou a tela, até o elemento aparecer. `scrollIntoView` rolaria também o que está em volta dela, e o
 * desenho sairia da tela.
 */
export function rolarAte(el: HTMLElement | null, noTopo = false): void {
  const area = el && areaDe(el);
  if (!area) return;
  const { caixa, topo, fundo } = area;
  const e = el.getBoundingClientRect();
  if (noTopo || e.top < topo) caixa.scrollTop += e.top - topo - 4;
  else if (e.bottom > fundo) caixa.scrollTop += Math.min(e.bottom - fundo + 10, e.top - topo);
}
