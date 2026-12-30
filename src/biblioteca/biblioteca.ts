// Biblioteca de símbolos e cômodos prontos. Tudo vem da pasta /biblioteca e é embutido no site na hora de
// publicar: nenhum símbolo é buscado depois, então nenhum falta na imagem por causa da internet.
import { z } from 'zod';
import manifesto from '../../biblioteca/manifest.json';
import { type Base, esquemaBase } from '../dominio/bases.ts';
import { esquemaVeiculo, type Veiculo, VISTAS } from '../dominio/veiculos.ts';
import { esquemaViaPronta, type ViaPronta } from '../dominio/vias.ts';
import { type DesenhoVetorial, lerSvg } from './svg.ts';

const esquemaCategoria = z.object({ id: z.string(), nome: z.string() });
export const esquemaSimbolo = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nome: z.string().min(1),
  categoria: z.string(),
  arquivo: z.string(),
  /** Tamanho real, em metros. */
  largura: z.number().positive(),
  altura: z.number().positive(),
  /**
   * Só para o que entra em parede. "janela" ocupa a espessura da parede; "porta" sai da parede para dentro
   * do cômodo.
   */
  encaixe: z.enum(['porta', 'janela']).optional(),
  /** É vestígio: recebe número e entra na legenda. */
  vestigio: z.boolean().default(false),
  /** Texto da legenda. Sem ele, vale o nome. */
  descricao: z.string().optional(),
  /** Menor tamanho no papel, em milímetros, para o que é pequeno demais na escala do croqui. */
  minimoMm: z.number().positive().optional(),
  /** Largura e altura mudam juntas. */
  proporcional: z.boolean().default(false),
  /** O que a trena alcança além do centro: os quatro cantos de um veículo, as duas pontas de uma marca comprida. */
  medir: z.enum(['centro', 'cantos', 'pontas']).default('centro'),
  /**
   * Como o símbolo entra quando é posto sobre uma via: ao longo dela, atravessado, ou atravessado de borda a borda da
   * pista. Só vale na hora de colocar.
   */
  naVia: z.enum(['ao-longo', 'atravessado', 'de-borda-a-borda']).optional(),
  /** Pode ser espelhado sem mudar de significado. */
  espelhavel: z.boolean().default(true),
  /** Tem partes que recebem a cor escolhida, marcadas no arquivo com data-pintura="sim". */
  pintavel: z.boolean().default(false),
  /** Letra da etiqueta que identifica o objeto na legenda, como o V de V1. */
  etiqueta: z.string().max(2).optional(),
  /** Símbolos com a mesma família são o mesmo objeto em outra posição. A lista mostra só o primeiro. */
  familia: z.string().optional(),
  /** Nome desta posição entre as da família. */
  variante: z.string().optional(),
  /** Aceita um texto curto no meio do desenho, como o número da placa de velocidade. */
  escrito: z.object({ rotulo: z.string(), exemplo: z.string(), tamanho: z.number().positive() }).optional(),
  /** Outras palavras que acham o símbolo na busca. */
  palavras: z.array(z.string()).default([]),
});
export type Simbolo = z.infer<typeof esquemaSimbolo>;
export type Categoria = z.infer<typeof esquemaCategoria>;

const codigos = import.meta.glob<string>('/biblioteca/**/*.svg', { query: '?raw', import: 'default', eager: true });
const fotos = import.meta.glob<string>('/biblioteca/**/*.{png,jpg,jpeg,webp}', { query: '?url', import: 'default', eager: true });

/** Fica só com o que está certo. Uma linha errada no manifest.json não derruba o site. */
function validos<T>(itens: unknown[], esquema: z.ZodType<T>, oQue: string): T[] {
  return itens.flatMap((item) => {
    const r = esquema.safeParse(item);
    if (r.success) return [r.data];
    console.warn(`manifest.json: ${oQue} ignorado`, item, r.error.issues);
    return [];
  });
}

export const categorias: Categoria[] = validos(manifesto.categorias, esquemaCategoria, 'categoria');
export const simbolos: Simbolo[] = validos(manifesto.simbolos, esquemaSimbolo, 'símbolo').filter((s) => {
  const existe = `/biblioteca/${s.arquivo}` in codigos || `/biblioteca/${s.arquivo}` in fotos;
  if (!existe) console.warn(`manifest.json: arquivo não encontrado: ${s.arquivo}`);
  return existe;
});
export const bases: Base[] = validos(manifesto.bases, esquemaBase, 'cômodo');
export const vias: ViaPronta[] = validos(manifesto.vias, esquemaViaPronta, 'via');

const porId = new Map(simbolos.map((s) => [s.id, s]));
export const acharSimbolo = (id: string): Simbolo | undefined => porId.get(id);

/** O objeto em todas as posições que ele tem. Vazia para quem só tem uma. */
export const posicoesDe = (s: Simbolo): Simbolo[] => (s.familia ? simbolos.filter((x) => x.familia === s.familia) : []);

/** O que aparece nas listas: um cartão por objeto. As outras posições são escolhidas depois, ou achadas na busca. */
const primeiros = new Map<string, Simbolo>();
for (const s of simbolos) if (s.familia && !primeiros.has(s.familia)) primeiros.set(s.familia, s);
export const naLista = (s: Simbolo): boolean => !s.familia || primeiros.get(s.familia) === s;

/** Só entra na lista o veículo que tem todas as vistas desenhadas. */
export const veiculos: Veiculo[] = validos(manifesto.veiculos, esquemaVeiculo, 'veículo').filter((v) => VISTAS.every((vista) => porId.has(`${v.id}-${vista}`)));

/** Símbolo pronto para desenhar: em traços, ou como imagem quando o arquivo não permite traços. */
export type Arte = { tipo: 'tracos'; desenho: DesenhoVetorial } | { tipo: 'imagem'; endereco: string };
const artes = new Map<string, Arte>();

export function arteDoSimbolo(id: string): Arte | null {
  const pronta = artes.get(id);
  if (pronta) return pronta;
  const s = porId.get(id);
  if (!s) return null;
  const codigo = codigos[`/biblioteca/${s.arquivo}`];
  let arte: Arte;
  if (codigo === undefined) arte = { tipo: 'imagem', endereco: fotos[`/biblioteca/${s.arquivo}`]! };
  else {
    try {
      arte = { tipo: 'tracos', desenho: lerSvg(codigo) };
    } catch (erro) {
      console.warn(`${s.arquivo}: desenhado como imagem`, erro);
      arte = { tipo: 'imagem', endereco: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(codigo)}` };
    }
  }
  artes.set(id, arte);
  return arte;
}

/** Endereço para mostrar o símbolo numa lista. */
export function miniaturaDoSimbolo(s: Simbolo): string {
  const codigo = codigos[`/biblioteca/${s.arquivo}`];
  return codigo === undefined ? fotos[`/biblioteca/${s.arquivo}`]! : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(codigo)}`;
}

const semAcento = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Busca sem depender de acento nem de maiúscula. Primeiro o que começa com o texto, depois o que o contém. */
export function buscarSimbolos(lista: readonly Simbolo[], busca: string): Simbolo[] {
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return [...lista];
  const achados = lista.filter((s) => {
    const texto = semAcento([s.nome, s.descricao ?? '', ...s.palavras].join(' '));
    return termos.every((t) => texto.includes(t));
  });
  const ordem = (s: Simbolo) => {
    const nome = semAcento(s.nome);
    return nome.startsWith(termos[0]!) ? 0 : nome.includes(termos[0]!) ? 1 : 2;
  };
  return achados.sort((a, b) => ordem(a) - ordem(b));
}

export const descricaoPadrao = (s: Simbolo): string => s.descricao ?? s.nome;
