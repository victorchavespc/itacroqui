// Etiqueta de objeto (V1, V2…): identifica o veículo no desenho e na legenda, sem misturar com o número dos vestígios.
import { cantosDoObjeto } from './caixas.ts';
import { caixaDosPontos } from './geometria.ts';
import { type Ambiente, ETIQUETA_MM, type InfoDoSimbolo, larguraDaEtiqueta } from './papel.ts';
import { type CorDeObjeto, type Croqui, doTipo, type Elemento, type Etiqueta, type SimboloNoCroqui, visivel } from './tipos.ts';

/** Concorda com "cor", e por isso serve a qualquer objeto. */
export const NOME_DA_COR: Record<CorDeObjeto, string> = {
  branco: 'branca',
  preto: 'preta',
  prata: 'prata',
  cinza: 'cinza',
  vermelho: 'vermelha',
  azul: 'azul',
  verde: 'verde',
  amarelo: 'amarela',
  laranja: 'laranja',
  marrom: 'marrom',
};

/** "Hatch na cor azul, tombado sobre o lado direito". Só junta o que o Perito escolheu. */
export function descreverObjeto(info: InfoDoSimbolo | undefined, cor: CorDeObjeto | undefined): string {
  const [nome, ...resto] = (info?.descricao ?? info?.nome ?? 'Objeto').split(', ');
  return [`${nome}${cor ? ` na cor ${NOME_DA_COR[cor]}` : ''}`, ...resto].join(', ');
}

/** O menor número ainda sem uso com esta letra. As etiquetas que já existem nunca mudam sozinhas. */
export function proximaEtiqueta(elementos: readonly Elemento[], letra: string): string {
  const usadas = new Set(doTipo(elementos, 'simbolo').map((s) => s.etiqueta?.texto.toUpperCase()));
  let n = 1;
  while (usadas.has(`${letra}${n}`)) n++;
  return `${letra}${n}`;
}

/** Encostada no objeto, do lado direito dele. */
export function etiquetaAoLado(e: SimboloNoCroqui, texto: string, amb: Ambiente): Pick<Etiqueta, 'dx' | 'dy'> {
  const c = caixaDosPontos(cantosDoObjeto(e, amb));
  return { dx: c.largura / amb.mm / 2 + larguraDaEtiqueta(texto, amb) / 2 + 1.2, dy: 0 };
}

/** Moto e bicicleta ficam sempre com a etiqueta ao lado: quando a folha cresce, ela as cobriria. */
const MENOR_COM_ETIQUETA_DENTRO = 3;

/** Em cima do objeto, quando cabe nele; ao lado, quando o cobriria. */
export function novaEtiqueta(e: SimboloNoCroqui, texto: string, amb: Ambiente): Etiqueta {
  const [largura, altura] = [larguraDaEtiqueta(texto, amb), ETIQUETA_MM.altura];
  const c = caixaDosPontos(cantosDoObjeto(e, amb));
  const [l, h] = [c.largura / amb.mm, c.altura / amb.mm];
  const cabe = Math.max(e.largura, e.altura) > MENOR_COM_ETIQUETA_DENTRO && h > altura * 1.15 && l > largura * 1.05 && Math.max(l / largura, h / altura) > 2.2;
  return { texto, descricao: '', ...(cabe ? { dx: 0, dy: 0 } : etiquetaAoLado(e, texto, amb)) };
}

export const comEtiqueta = (croqui: Croqui, e: SimboloNoCroqui, letra: string, amb: Ambiente): SimboloNoCroqui => ({
  ...e,
  etiqueta: novaEtiqueta(e, proximaEtiqueta(croqui.elementos, letra), amb),
});

const emOrdem = new Intl.Collator('pt-BR', { numeric: true });

/** Objetos etiquetados, na ordem da legenda: V1, V2, V10. */
export const etiquetados = (croqui: Croqui): (SimboloNoCroqui & { etiqueta: Etiqueta })[] =>
  doTipo(croqui.elementos, 'simbolo')
    .filter((s): s is SimboloNoCroqui & { etiqueta: Etiqueta } => !!s.etiqueta && visivel(croqui, s))
    .sort((a, b) => emOrdem.compare(a.etiqueta.texto, b.etiqueta.texto));

export const descricaoDaEtiqueta = (e: SimboloNoCroqui & { etiqueta: Etiqueta }, amb: Pick<Ambiente, 'simbolo'>): string =>
  e.etiqueta.descricao.trim() || descreverObjeto(amb.simbolo(e.simbolo), e.cor);
