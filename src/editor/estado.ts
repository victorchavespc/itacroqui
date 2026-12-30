// Estado do editor. O croqui gravado nunca é alterado: cada mudança cria outro e o anterior vai para a
// lista do desfazer. Durante um gesto, o que aparece é o rascunho.
import { create } from 'zustand';
import { avisar } from '../comum/avisos.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { medirFolha } from '../desenho/folha.ts';
import { achar, ajustarAoDesenho, arrumar } from '../dominio/croqui.ts';
import type { Guia, PontoEncaixado } from '../dominio/encaixe.ts';
import type { Ponto } from '../dominio/geometria.ts';
import { foraDoLugar, motivosSemEscala, temEscala, viasPorMedir } from '../dominio/medidas.ts';
import { lugaresPossiveis } from '../dominio/amarracao.ts';
import type { MedidaLida } from '../dominio/numeros.ts';
import type { Amarracao, Croqui } from '../dominio/tipos.ts';
import { enquadrar, manterNoLugar, type Tela, telaLarga, type Vista } from './vista.ts';

export type FerramentaDeDesenho = 'linha' | 'seta' | 'seta-curva' | 'livre' | 'retangulo' | 'elipse' | 'muro' | 'cerca' | 'defensa' | 'pneu' | 'sulco';
export type Ferramenta = 'selecionar' | 'parede' | 'medida' | 'ponto-fixo' | 'calibrar' | FerramentaDeDesenho;
export type Painel = 'simbolos' | 'vestigio' | 'lista' | 'camadas' | 'escala' | 'desenho' | 'mais' | 'editar' | 'comodo' | 'titulo' | 'amarrar' | 'calibrar' | 'grade' | 'girar' | 'dados';

/** O que já foi preenchido da amarração. Fica aqui para não se perder quando se vai ao desenho marcar um ponto fixo. */
export interface Amarrando {
  /** Vestígio que está sendo amarrado. */
  id: string;
  tipo: Amarracao['tipo'];
  refs: [string | null, string | null];
  medidas: [MedidaLida | null, MedidaLida | null];
  origem: 'aferida' | 'informada';
  fonte: string;
  ponto: Amarracao['ponto'];
  /** Qual dos pontos fixos está sendo marcado no desenho. */
  marcando: 0 | 1 | null;
}

export interface EstadoDoEditor {
  croqui: Croqui | null;
  rascunho: Croqui | null;
  passado: Croqui[];
  futuro: Croqui[];
  selecao: string[];
  ferramenta: Ferramenta;
  painel: Painel | null;
  /** Tocar em vários objetos soma à seleção. */
  varios: boolean;
  encaixe: boolean;
  guias: Guia[];
  /** Primeiro ponto de uma parede, medida ou linha, à espera do segundo. */
  inicio: PontoEncaixado | null;
  /** Ponto onde o dedo ou o mouse está encaixado agora. */
  alvo: PontoEncaixado | null;
  /** Retângulo de seleção com o mouse, em metros. */
  laco: { a: Ponto; b: Ponto } | null;
  amarrando: Amarrando | null;
  /** Última parede desenhada, para digitar o comprimento sem sair da ferramenta. */
  ultimaParede: string | null;
  vista: Vista;
  tela: Tela;
  /** A folha inteira está à vista; continua assim quando ela cresce. */
  ajustada: boolean;
  /** A pessoa está usando o dedo, e não mouse ou caneta: alvos e folgas ficam maiores. */
  dedo: boolean;
  /** Onde está o dedo enquanto ele escolhe um ponto exato: mostra a lupa. */
  lupa: Ponto | null;
}

const INICIAL: EstadoDoEditor = {
  croqui: null,
  rascunho: null,
  passado: [],
  futuro: [],
  selecao: [],
  ferramenta: 'selecionar',
  painel: null,
  varios: false,
  encaixe: true,
  guias: [],
  inicio: null,
  alvo: null,
  laco: null,
  amarrando: null,
  ultimaParede: null,
  vista: { escala: 0.2, x: 8, y: 8 },
  tela: { largura: 0, altura: 0 },
  ajustada: true,
  dedo: matchMedia('(pointer: coarse)').matches,
  lupa: null,
};

export const useEditor = create<EstadoDoEditor>()(() => INICIAL);
const { getState: ler, setState: mudar } = useEditor;
export { ler, mudar };

const LIMITE_DO_DESFAZER = 100;
/** Croqui em que a escala foi conferida com a pessoa pela última vez. */
let conferido: Croqui | null = null;

let painelInicial: Painel | null = null;
/** Painel que aparece quando o próximo croqui abrir. */
export const comecarNoPainel = (painel: Painel): void => void (painelInicial = painel);

export function abrirNoEditor(croqui: Croqui): void {
  const { tela, encaixe, dedo } = ler();
  conferido = croqui;
  const painel = painelInicial;
  painelInicial = null;
  mudar({ ...INICIAL, croqui, painel, tela, encaixe, dedo, vista: tela.largura ? enquadrar(tela, medirFolha(croqui).alturaTotal) : INICIAL.vista });
}

export const croquiAtual = (): Croqui => ler().croqui!;
/** O que está na tela: o rascunho do gesto ou o croqui gravado. */
export const croquiVisivel = (e: EstadoDoEditor): Croqui | null => e.rascunho ?? e.croqui;

// ---------------------------------------------------------------- vista

let animacao = 0;

/** Leva a vista até o destino em um instante curto, para a pessoa entender o que mudou. */
export function irPara(destino: Vista): void {
  cancelAnimationFrame(animacao);
  const de = ler().vista;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (parado || Math.abs(de.escala - destino.escala) + Math.abs(de.x - destino.x) + Math.abs(de.y - destino.y) < 0.5) {
    mudar({ vista: destino });
    return;
  }
  const inicio = performance.now();
  const passo = (agora: number) => {
    const t = Math.min(1, (agora - inicio) / 180);
    const s = 1 - (1 - t) ** 3;
    const entre = (a: number, b: number) => a + (b - a) * s;
    mudar({ vista: { escala: entre(de.escala, destino.escala), x: entre(de.x, destino.x), y: entre(de.y, destino.y) } });
    if (t < 1) animacao = requestAnimationFrame(passo);
  };
  animacao = requestAnimationFrame(passo);
}

/** Interrompe a animação quando a pessoa começa a mexer. */
export const pararVista = (): void => cancelAnimationFrame(animacao);

export function verTudo(devagar = true): void {
  const { croqui, tela } = ler();
  if (!croqui || !tela.largura) return;
  const vista = enquadrar(tela, medirFolha(croqui).alturaTotal);
  pararVista();
  mudar({ ajustada: true, ...(devagar ? {} : { vista }) });
  if (devagar) irPara(vista);
}

/** O espaço do desenho mudou: girou o aparelho, abriu um painel ou o teclado. */
export function mudarTela(tela: Tela): void {
  const antes = ler();
  if (antes.tela.largura === tela.largura && antes.tela.altura === tela.altura) return;
  const primeira = antes.tela.largura === 0;
  // Com painel ou teclado aberto no celular a folha não encolhe: só sobra menos espaço embaixo.
  const digitando = document.activeElement?.matches('input, textarea') ?? false;
  const soMenosAltura = antes.tela.largura === tela.largura && !telaLarga() && (antes.painel !== null || digitando);
  mudar({ tela });
  if (!antes.croqui || !antes.ajustada || (soMenosAltura && !primeira)) return;
  pararVista();
  mudar({ vista: enquadrar(tela, medirFolha(antes.croqui).alturaTotal) });
}

/** Deixa a folha justa ao desenho, como ela sai na imagem. Não entra no desfazer: nada do desenho muda. */
export function apararFolha(): void {
  const { croqui, tela } = ler();
  if (!croqui) return;
  const novo = ajustarAoDesenho(croqui, AMBIENTE);
  if (novo === croqui) return;
  mudar({ croqui: novo, ajustada: true, ...(tela.largura ? { vista: enquadrar(tela, medirFolha(novo).alturaTotal) } : {}) });
}

function acompanharFolha(antes: Croqui, depois: Croqui): void {
  const { ajustada, tela, vista, painel } = ler();
  const coberta = painel !== null && !telaLarga();
  const mesmaFolha = antes.folha === depois.folha && medirFolha(antes).alturaTotal === medirFolha(depois).alturaTotal;
  if (mesmaFolha) return;
  if (ajustada && !coberta) {
    mudar({ vista: manterNoLugar(antes, depois, vista) });
    irPara(enquadrar(tela, medirFolha(depois).alturaTotal));
  } else mudar({ vista: manterNoLugar(antes, depois, vista) });
}

// ---------------------------------------------------------------- mudanças no croqui

/** Mostra o croqui de um gesto em andamento. */
export function ensaiar(rascunho: Croqui | null, guias: Guia[] = []): void {
  mudar({ rascunho, guias });
}

/** Grava uma mudança, que passa a poder ser desfeita. */
export function gravar(proximo: Croqui, extra: Partial<EstadoDoEditor> = {}): void {
  const { croqui, passado } = ler();
  if (!croqui || proximo === croqui) {
    mudar({ rascunho: null, guias: [], ...extra });
    return;
  }
  const novo = arrumar(proximo, AMBIENTE);
  const existem = new Set(novo.elementos.map((e) => e.id));
  const selecao = (extra.selecao ?? ler().selecao).filter((id) => existem.has(id));
  mudar({ rascunho: null, guias: [], ...extra, croqui: novo, passado: [...passado.slice(1 - LIMITE_DO_DESFAZER), croqui], futuro: [], selecao });
  acompanharFolha(croqui, novo);
}

function trocarPor(croqui: Croqui, passado: Croqui[], futuro: Croqui[]): void {
  const antes = croquiAtual();
  const existem = new Set(croqui.elementos.map((e) => e.id));
  const selecao = ler().selecao.filter((id) => existem.has(id));
  const { painel, inicio } = ler();
  conferido = croqui;
  mudar({
    croqui,
    passado,
    futuro,
    selecao,
    rascunho: null,
    guias: [],
    ultimaParede: null,
    painel: painel === 'editar' && selecao.length === 0 ? null : painel,
    // A corrente de paredes recomeça: o ponto de partida pode não existir mais.
    inicio: inicio?.ancora && !existem.has(inicio.ancora.id) ? null : inicio,
  });
  avisar(null);
  acompanharFolha(antes, croqui);
}

export function desfazer(): void {
  const { passado, futuro, croqui } = ler();
  const anterior = passado.at(-1);
  if (anterior && croqui) trocarPor(anterior, passado.slice(0, -1), [croqui, ...futuro]);
}

export function refazer(): void {
  const { passado, futuro, croqui } = ler();
  const [seguinte, ...resto] = futuro;
  if (seguinte && croqui) trocarPor(seguinte, [...passado, croqui], resto);
}

// ---------------------------------------------------------------- escala

/** Enquanto se desenham paredes ainda faltam medidas, e o formulário aberto já mostra se a medida bate. */
const medindo = (e: EstadoDoEditor): boolean =>
  e.ferramenta === 'parede' ||
  e.ferramenta === 'medida' ||
  e.ferramenta === 'ponto-fixo' ||
  e.painel === 'amarrar' ||
  e.painel === 'escala' ||
  e.rascunho !== null ||
  (e.painel === 'editar' && e.selecao.length === 1 && e.croqui !== null && 'medida' in (achar(e.croqui, e.selecao[0]!) ?? {}));

useEditor.subscribe((e) => {
  if (!e.croqui || e.croqui === conferido || medindo(e)) return;
  const antes = conferido;
  conferido = e.croqui;
  if (antes?.id === e.croqui.id) avisarSobreEscala(antes, e.croqui);
});

const jaSugeridos = new Set<string>();

/** Avisa quando a barra de escala sai e oferece colocá-la quando as medidas digitadas permitem. */
function avisarSobreEscala(antes: Croqui, depois: Croqui): void {
  const motivos = motivosSemEscala(depois);
  const abrir = { nome: 'Ver', fazer: () => mudar({ painel: 'escala', selecao: [] }) };
  if (temEscala(antes) && motivos.length > 0) {
    if (motivos.includes('divergencia')) avisar({ texto: 'Uma medida digitada não bate com o desenho. A barra de escala saiu.', erro: true, acao: abrir });
    else if (motivos.includes('amarracao')) {
      const v = foraDoLugar(depois)[0]!;
      const porEscolher = Array.isArray(lugaresPossiveis(depois.elementos, v.amarracao!));
      const texto = porEscolher ? `Falta tocar no lugar certo do vestígio ${v.numero}.` : `As distâncias do vestígio ${v.numero} são impossíveis.`;
      avisar({ texto: `${texto} Até lá, o croqui fica sem barra de escala.`, erro: !porEscolher, acao: abrir });
    } else if (motivos.includes('perspectiva')) avisar({ texto: 'Foto em perspectiva não tem escala. O croqui ficou sem a barra.', acao: abrir });
    else if (motivos.includes('imagem')) avisar({ texto: 'A imagem precisa ser calibrada. O croqui ficou sem escala.', acao: abrir });
    else if (motivos.includes('sem-medida')) avisar({ texto: `Falta medida digitada em alguma ${viasPorMedir(depois).length > 0 ? 'via' : 'parede'}. O croqui ficou sem escala.`, acao: abrir });
    return;
  }
  const pode = motivos.length === 1 && motivos[0] === 'nao-declarada';
  if (pode && !jaSugeridos.has(depois.id) && motivosSemEscala(antes).length > 1) {
    jaSugeridos.add(depois.id);
    avisar({
      texto: 'As medidas digitadas batem com o desenho. Pôr o croqui em escala?',
      acao: { nome: 'Pôr em escala', fazer: () => gravar({ ...croquiAtual(), emEscala: true }) },
    });
  }
}
