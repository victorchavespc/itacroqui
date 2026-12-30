// Rodapé da imagem: barra de escala ou aviso, notas, legenda e título. O aviso e as notas não podem ser
// desligados: são eles que dizem o que vale e o que não vale como medida.
import { referenciasEmOrdem } from '../dominio/amarracao.ts';
import { type BarraDeEscala, barraDeEscala, LARGURA_MM } from '../dominio/escala.ts';
import { descricaoDaEtiqueta, etiquetados } from '../dominio/etiquetas.ts';
import { ladoDesenhado } from '../dominio/grade.ts';
import { escreverCurto } from '../dominio/numeros.ts';
import { notasDasMedidas, temEscala } from '../dominio/medidas.ts';
import { type Ambiente, larguraDaEtiqueta, tamanhoDesenhado, TRACO_FINO_MM } from '../dominio/papel.ts';
import { type Croqui, doTipo, visivel } from '../dominio/tipos.ts';
import { emOrdem } from '../dominio/vestigios.ts';
import { TINTA } from './cores.ts';
import { desenharLetra, desenharNumero, escreverEtiqueta } from './elementos.ts';
import { type Pincel, POR_MM } from './pincel.ts';

export const AVISO_SEM_ESCALA = 'Croqui ilustrativo, sem escala';

const ESQUERDA = 12;
const DIREITA = LARGURA_MM - 10;
const TEXTO = 3.8;
const NOTA = 3.3;
const TITULO = 4.2;
const RAIO = 2.9;

interface Pedaco {
  texto: string;
  peso: number;
}
type LinhaDeTexto = Pedaco[];

export interface ItemDaLegenda {
  /** Número do vestígio, etiqueta do objeto ou letra do ponto fixo. */
  sinal: number | string;
  etiqueta?: boolean;
  linhas: string[];
  x: number;
  y: number;
  /** Do meio do sinal até o começo do texto. */
  recuo: number;
}

/** Tudo em milímetros, a partir do fim do desenho. */
export interface Rodape {
  altura: number;
  barra: (BarraDeEscala & { x: number; y: number }) | null;
  aviso: { x: number; y: number; alinhar: 'left' | 'center' } | null;
  notas: { x: number; y: number; linhas: string[] };
  separador: number | null;
  legenda: ItemDaLegenda[];
  titulo: { y: number; linhas: LinhaDeTexto[] } | null;
}

/** Quebra um texto em linhas que cabem na largura. */
export function quebrar(texto: string, largura: number, medir: (t: string) => number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.trim().split(/\s+/)) {
    const junto = atual ? `${atual} ${palavra}` : palavra;
    if (medir(junto) <= largura || !atual) atual = junto;
    else {
      linhas.push(atual);
      atual = palavra;
    }
    // Palavra maior que a linha inteira é cortada onde der.
    while (medir(atual) > largura && atual.length > 1) {
      let n = atual.length - 1;
      while (n > 1 && medir(atual.slice(0, n)) > largura) n--;
      linhas.push(atual.slice(0, n));
      atual = atual.slice(n);
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** "Croqui 01:" em negrito e o resto normal. */
export function partesDoTitulo(titulo: string): Pedaco[] {
  const m = /^(\s*croqui\s*[\w./-]*\s*:)(.*)$/is.exec(titulo);
  if (!m) return [{ texto: titulo.trim(), peso: 500 }];
  const partes = [{ texto: m[1]!.trim(), peso: 700 }];
  if (m[2]!.trim()) partes.push({ texto: m[2]!.trim(), peso: 500 });
  return partes;
}

function quebrarTitulo(titulo: string, largura: number, amb: Ambiente): LinhaDeTexto[] {
  const espaco = amb.medirTexto(' ', TITULO, 500);
  const palavras = partesDoTitulo(titulo).flatMap((p) => p.texto.split(/\s+/).filter(Boolean).map((texto) => ({ texto, peso: p.peso })));
  const linhas: LinhaDeTexto[] = [];
  let atual: LinhaDeTexto = [];
  let usado = 0;
  for (const p of palavras) {
    const l = amb.medirTexto(p.texto, TITULO, p.peso);
    if (atual.length > 0 && usado + espaco + l > largura) {
      linhas.push(atual);
      atual = [];
      usado = 0;
    }
    usado += (atual.length > 0 ? espaco : 0) + l;
    atual.push(p);
  }
  if (atual.length > 0) linhas.push(atual);
  return linhas;
}

const lista = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** Avisa o que foi ampliado para aparecer. Só faz sentido em croqui com escala. */
export function notasDosAmpliados(croqui: Croqui, amb: Ambiente): string[] {
  if (!temEscala(croqui)) return [];
  const vestigios = notaDosVestigios(croqui, amb);
  const outros = doTipo(croqui.elementos, 'simbolo').some((s) => visivel(croqui, s) && tamanhoDesenhado(s, amb).ampliado);
  return [...(vestigios ? [vestigios] : []), ...(outros ? ['Símbolos pequenos: ampliados, fora de escala'] : [])];
}

function notaDosVestigios(croqui: Croqui, amb: Ambiente): string | null {
  const ampliados = emOrdem(croqui.elementos).filter((v) => visivel(croqui, v) && v.simbolo !== null && tamanhoDesenhado(v, amb).ampliado);
  if (ampliados.length === 0) return null;
  const numeros = ampliados.map((v) => String(v.numero));
  return ampliados.length === 1
    ? `Vestígio ${numeros[0]}: símbolo ampliado, fora de escala`
    : `Vestígios ${lista.format(numeros)}: símbolos ampliados, fora de escala`;
}

/** Vestígios pelo número, objetos pela etiqueta e, por fim, os pontos fixos de que as distâncias partem. */
function gruposDaLegenda(croqui: Croqui, amb: Ambiente): { sinal: number | string; descricao: string; etiqueta?: boolean }[][] {
  const pontos = croqui.camadas.medidas.visivel ? referenciasEmOrdem(croqui.elementos) : [];
  return [
    emOrdem(croqui.elementos).filter((v) => visivel(croqui, v)).map((v) => ({ sinal: v.numero, descricao: v.descricao })),
    etiquetados(croqui).map((e) => ({ sinal: e.etiqueta.texto, descricao: descricaoDaEtiqueta(e, amb), etiqueta: true })),
    pontos.map((r) => ({ sinal: r.letra, descricao: r.descricao })),
  ];
}

export function montarRodape(croqui: Croqui, amb: Ambiente): Rodape {
  const comEscala = temEscala(croqui);
  // O lado do quadrado é uma medida do desenho: sem escala, ele não quer dizer nada.
  const grade = comEscala && croqui.saida.grade ? [`Quadriculado de ${escreverCurto(ladoDesenhado(croqui))}\u00a0m`] : [];
  const notas = [...notasDasMedidas(croqui), ...grade, ...notasDosAmpliados(croqui, amb)];

  let y = 0;
  const barra = comEscala ? { ...barraDeEscala(croqui.folha), x: ESQUERDA + 1, y } : null;
  const medirAviso = amb.medirTexto(AVISO_SEM_ESCALA, TEXTO, 600);
  const fimDaBarra = barra ? barra.x + 2 * barra.trechoMm + 10 : ESQUERDA + medirAviso + 9;
  const medirNota = (t: string) => amb.medirTexto(t, NOTA, 500, true);
  const linhasDeNota = notas.flatMap((n) => quebrar(n, DIREITA - fimDaBarra, medirNota));
  const aviso = comEscala
    ? null
    : linhasDeNota.length > 0
      ? { x: ESQUERDA, y: y + 3, alinhar: 'left' as const }
      : { x: LARGURA_MM / 2, y: y + 3, alinhar: 'center' as const };
  y += Math.max(comEscala ? 6.6 : 4, linhasDeNota.length * 4.3 - 0.6);

  // Legenda em duas colunas, na ordem de leitura. Descrição longa ocupa a linha inteira.
  const legenda: ItemDaLegenda[] = [];
  let separador: number | null = null;
  const grupos = croqui.saida.legenda ? gruposDaLegenda(croqui, amb) : [];
  const itens = grupos.flat();
  if (itens.length > 0) {
    y += 3.6;
    separador = y;
    y += 5;
    const coluna = (DIREITA - ESQUERDA) / 2;
    // Etiqueta comprida, como "CAM2", empurra os textos do grupo todo, para eles continuarem alinhados.
    const meia = Math.max(RAIO, ...itens.map((v) => (v.etiqueta ? larguraDaEtiqueta(String(v.sinal), amb) / 2 : 0)));
    const recuo = meia + 3;
    const medir = (t: string) => amb.medirTexto(t, TEXTO, 500);
    const curtas = itens.every((v) => medir(v.descricao) <= coluna - recuo - meia - 2);
    const porLinha = curtas && itens.length > 1 ? 2 : 1;
    // Cada grupo começa numa linha nova.
    const fileiras = grupos.flatMap((g) => g.flatMap((_, i) => (i % porLinha === 0 ? [g.slice(i, i + porLinha)] : [])));
    for (const fileira of fileiras) {
      let maior = 1;
      fileira.forEach((v, c) => {
        const x = ESQUERDA + meia + c * coluna;
        const linhas = quebrar(v.descricao, DIREITA - x - recuo, medir);
        maior = Math.max(maior, linhas.length);
        legenda.push({ sinal: v.sinal, linhas, x, y, recuo, ...(v.etiqueta ? { etiqueta: true } : {}) });
      });
      y += 7.4 + (maior - 1) * 4.8;
    }
    y -= 4;
  }

  let titulo: Rodape['titulo'] = null;
  if (croqui.saida.titulo && croqui.titulo.trim()) {
    y += itens.length > 0 ? 8.4 : 8;
    const linhas = quebrarTitulo(croqui.titulo, LARGURA_MM - 16, amb);
    titulo = { y, linhas };
    y += (linhas.length - 1) * 5.4;
  }
  return { altura: y + 5, barra, aviso, notas: { x: fimDaBarra, y: 2.4, linhas: linhasDeNota }, separador, legenda, titulo };
}

/** Desenha com a origem já no fim do desenho. */
export function desenharRodape(pincel: Pincel, r: Rodape): void {
  const { ctx, amb } = pincel;
  const u = POR_MM;
  if (r.barra) {
    const { x, y, trechoMm, rotulos } = r.barra;
    ctx.beginPath();
    ctx.rect(x * u, y * u, trechoMm * u, 2 * u);
    pincel.preencher(TINTA);
    ctx.beginPath();
    ctx.rect(x * u, y * u, 2 * trechoMm * u, 2 * u);
    pincel.contornar(TRACO_FINO_MM * 1.3);
    rotulos.forEach((t, i) => pincel.texto(t, (x + i * trechoMm) * u, (y + 5.9) * u, { tamanhoMm: 3.7, peso: 500, alinhar: 'center' }));
  }
  if (r.aviso) pincel.texto(AVISO_SEM_ESCALA, r.aviso.x * u, r.aviso.y * u, { tamanhoMm: TEXTO, peso: 600, alinhar: r.aviso.alinhar });
  r.notas.linhas.forEach((t, i) => pincel.texto(t, r.notas.x * u, (r.notas.y + i * 4.3) * u, { tamanhoMm: NOTA, italico: true }));
  if (r.separador !== null) {
    ctx.beginPath();
    ctx.moveTo(ESQUERDA * u, r.separador * u);
    ctx.lineTo(DIREITA * u, r.separador * u);
    pincel.contornar(TRACO_FINO_MM);
  }
  for (const item of r.legenda) {
    if (typeof item.sinal === 'number') desenharNumero(pincel, item.sinal, item.x * u, item.y * u, RAIO);
    else if (item.etiqueta) escreverEtiqueta(pincel, item.sinal, item.x * u, item.y * u);
    else desenharLetra(pincel, item.sinal, item.x * u, item.y * u);
    item.linhas.forEach((t, i) => pincel.texto(t, (item.x + item.recuo) * u, (item.y + 1.35 + i * 4.8) * u, { tamanhoMm: TEXTO }));
  }
  r.titulo?.linhas.forEach((linha, i) => {
    const espaco = amb.medirTexto(' ', TITULO, 500);
    const larguras = linha.map((p) => amb.medirTexto(p.texto, TITULO, p.peso));
    let x = (LARGURA_MM - larguras.reduce((a, b) => a + b, 0) - espaco * (linha.length - 1)) / 2;
    linha.forEach((p, j) => {
      pincel.texto(p.texto, x * u, (r.titulo!.y + i * 5.4) * u, { tamanhoMm: TITULO, peso: p.peso });
      x += larguras[j]! + espaco;
    });
  });
}

/** Há algum vestígio para listar? Usado pelas telas. */
export const temVestigio = (croqui: Croqui): boolean => doTipo(croqui.elementos, 'vestigio').length > 0;
