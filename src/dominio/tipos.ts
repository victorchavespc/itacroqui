// Modelo de dados do croqui. Os esquemas também validam o arquivo .croqui recebido de outro Perito.
// Coordenadas e tamanhos em METROS. Só o que é anotação (texto, marcador, afastamento da cota) usa
// MILÍMETROS DE PAPEL, sempre com "mm" no nome.
import { z } from 'zod';

export const VERSAO_DO_FORMATO = 1;
export const MAIOR_TITULO = 300;

// O zod geraria código na hora para validar mais depressa, e a política de segurança do site não permite isso.
z.config({ jitless: true });

const numero = z.number().finite();
const positivo = numero.positive();
const ponto = z.object({ x: numero, y: numero });

/**
 * De onde vem o número de uma medida. A calculada não guarda valor, de propósito: é refeita a partir do
 * desenho toda vez que aparece, então nunca pode ser confundida com o que foi digitado.
 */
export const esquemaMedida = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('calculada') }),
  z.object({ tipo: z.literal('aferida'), valor: positivo, casas: z.number().int().min(0).max(4) }),
  z.object({
    tipo: z.literal('informada'),
    valor: positivo,
    casas: z.number().int().min(0).max(4),
    fonte: z.string().trim().min(1).max(120),
  }),
]);

/** Prende uma ponta a um ponto notável de outro elemento (canto, centro, pé da perpendicular…). */
const ancora = z.object({ id: z.string(), ponto: z.string() });
const ponta = ponto.extend({ ancora: ancora.optional() });

const comum = { id: z.string().min(1), grupo: z.string().optional(), travado: z.boolean().default(false) };
const cor = z.enum(['preto', 'cinza', 'vermelho', 'azul']).default('preto');
const espessuraDeLinha = z.enum(['fina', 'media', 'grossa']).default('media');

const parede = z.object({
  ...comum,
  tipo: z.literal('parede'),
  /** De a até b corre a face interna, a que a trena mede. */
  a: ponto,
  b: ponto,
  espessura: positivo,
  /** Lado para onde a espessura cresce: 1 é a esquerda de quem vai de a para b. */
  lado: z.union([z.literal(1), z.literal(-1)]),
  medida: esquemaMedida,
  mostrarMedida: z.boolean().default(false),
});

const abertura = z.object({
  ...comum,
  tipo: z.literal('abertura'),
  parede: z.string(),
  /** Distância do ponto a da parede até o centro da abertura. */
  posicao: numero,
  largura: positivo,
  simbolo: z.string(),
  espelhar: z.boolean().default(false),
  paraFora: z.boolean().default(false),
});

const objeto = {
  x: numero,
  y: numero,
  giro: numero.default(0),
  largura: positivo,
  altura: positivo,
  espelhar: z.boolean().default(false),
};

const simbolo = z.object({ ...comum, tipo: z.literal('simbolo'), simbolo: z.string(), ...objeto });

const vestigio = z.object({
  ...comum,
  tipo: z.literal('vestigio'),
  numero: z.number().int().min(1).max(999),
  descricao: z.string().max(200),
  /** Vazio quando é só o marcador numerado. */
  simbolo: z.string().nullable(),
  ...objeto,
  /** Onde fica o número, em milímetros de papel a partir do vestígio. */
  marcadorMm: z.object({ dx: numero, dy: numero }),
});

const cota = z.object({
  ...comum,
  tipo: z.literal('cota'),
  a: ponta,
  b: ponta,
  /** Distância da linha de cota até os pontos medidos, em milímetros de papel. */
  afastamentoMm: numero.default(0),
  medida: esquemaMedida,
});

const linha = z.object({
  ...comum,
  tipo: z.literal('linha'),
  pontos: z.array(ponto).min(2).max(5000),
  livre: z.boolean().default(false),
  seta: z.enum(['nenhuma', 'fim', 'ambas']).default('nenhuma'),
  cor,
  espessura: espessuraDeLinha,
  tracejada: z.boolean().default(false),
});

const forma = z.object({
  ...comum,
  tipo: z.literal('forma'),
  forma: z.enum(['retangulo', 'elipse']),
  x: numero,
  y: numero,
  giro: numero.default(0),
  largura: positivo,
  altura: positivo,
  cor,
  espessura: espessuraDeLinha,
  tracejada: z.boolean().default(false),
  fundo: z.enum(['nenhum', 'branco', 'cinza', 'hachura']).default('nenhum'),
});

const texto = z.object({
  ...comum,
  tipo: z.literal('texto'),
  x: numero,
  y: numero,
  giro: numero.default(0),
  texto: z.string().max(500),
  tamanho: z.enum(['pequeno', 'normal', 'grande']).default('normal'),
  negrito: z.boolean().default(false),
});

const norte = z.object({ ...comum, tipo: z.literal('norte'), x: numero, y: numero, giro: numero.default(0) });

const imagem = z.object({
  ...comum,
  tipo: z.literal('imagem'),
  /** Chave da foto, guardada fora do croqui. */
  imagem: z.string(),
  x: numero,
  y: numero,
  giro: numero.default(0),
  largura: positivo,
  altura: positivo,
  opacidade: z.number().min(0.1).max(1).default(1),
});

export const esquemaElemento = z.discriminatedUnion('tipo', [
  parede,
  abertura,
  simbolo,
  vestigio,
  cota,
  linha,
  forma,
  texto,
  norte,
  imagem,
]);

export const TIPOS_DE_CROQUI = ['interno', 'via', 'veiculo', 'corpo', 'trajetoria', 'externo', 'branco'] as const;
/** De baixo para cima. Os vestígios ficam por cima de tudo. */
export const CAMADAS = ['base', 'paredes', 'objetos', 'desenhos', 'medidas', 'vestigios'] as const;

const estadoDaCamada = z.object({ visivel: z.boolean(), travada: z.boolean() });

export const esquemaCroqui = z.object({
  versao: z.literal(VERSAO_DO_FORMATO),
  id: z.string().min(1),
  titulo: z.string().max(MAIOR_TITULO),
  tipo: z.enum(TIPOS_DE_CROQUI),
  criadoEm: z.string(),
  alteradoEm: z.string(),
  /** O Perito declarou que o desenho segue as medidas reais. A barra ainda depende de elas conferirem. */
  emEscala: z.boolean(),
  /** Pedaço do mundo que aparece na folha, em metros. A largura dela corresponde a 16 cm no Word. */
  folha: z.object({ x: numero, y: numero, largura: positivo, altura: positivo }),
  numeracaoTravada: z.boolean().default(false),
  camadas: z.object({
    base: estadoDaCamada,
    paredes: estadoDaCamada,
    objetos: estadoDaCamada,
    desenhos: estadoDaCamada,
    vestigios: estadoDaCamada,
    medidas: estadoDaCamada,
  }),
  elementos: z.array(esquemaElemento).max(5000),
  saida: z.object({ titulo: z.boolean(), legenda: z.boolean(), pretoBranco: z.boolean() }),
});

export type Medida = z.infer<typeof esquemaMedida>;
export type Ancora = z.infer<typeof ancora>;
export type Ponta = z.infer<typeof ponta>;
export type Parede = z.infer<typeof parede>;
export type Abertura = z.infer<typeof abertura>;
export type SimboloNoCroqui = z.infer<typeof simbolo>;
export type Vestigio = z.infer<typeof vestigio>;
export type Cota = z.infer<typeof cota>;
export type Linha = z.infer<typeof linha>;
export type Forma = z.infer<typeof forma>;
export type Texto = z.infer<typeof texto>;
export type Norte = z.infer<typeof norte>;
export type Imagem = z.infer<typeof imagem>;
export type Elemento = z.infer<typeof esquemaElemento>;
export type TipoDeElemento = Elemento['tipo'];
export type Croqui = z.infer<typeof esquemaCroqui>;
export type TipoDeCroqui = Croqui['tipo'];
export type Camada = (typeof CAMADAS)[number];
export type Cor = Linha['cor'];
export type EspessuraDeLinha = Linha['espessura'];

/** Elementos com centro, tamanho e giro próprios. */
export type Objeto = SimboloNoCroqui | Vestigio | Forma | Imagem;

export const CAMADA_DO_TIPO: Record<TipoDeElemento, Camada> = {
  imagem: 'base',
  parede: 'paredes',
  abertura: 'paredes',
  simbolo: 'objetos',
  linha: 'desenhos',
  forma: 'desenhos',
  vestigio: 'vestigios',
  cota: 'medidas',
  texto: 'medidas',
  norte: 'medidas',
};

export const ehObjeto = (e: Elemento): e is Objeto =>
  e.tipo === 'simbolo' || e.tipo === 'vestigio' || e.tipo === 'forma' || e.tipo === 'imagem';

export function doTipo<T extends TipoDeElemento>(elementos: readonly Elemento[], tipo: T): Extract<Elemento, { tipo: T }>[] {
  return elementos.filter((e): e is Extract<Elemento, { tipo: T }> => e.tipo === tipo);
}

/** O elemento aparece e pode ser tocado? Depende da camada e da trava do próprio elemento. */
export const visivel = (c: Croqui, e: Elemento): boolean => c.camadas[CAMADA_DO_TIPO[e.tipo]].visivel;
export const camadaTravada = (c: Croqui, e: Elemento): boolean => c.camadas[CAMADA_DO_TIPO[e.tipo]].travada;
export const podeMexer = (c: Croqui, e: Elemento): boolean => !e.travado && !camadaTravada(c, e);
