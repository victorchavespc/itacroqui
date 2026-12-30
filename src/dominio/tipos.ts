// Modelo de dados do croqui. Os esquemas também validam o arquivo .croqui recebido de outro Perito.
// Coordenadas e tamanhos em METROS. Só o que é anotação (texto, marcador, afastamento da cota) usa
// MILÍMETROS DE PAPEL, sempre com "mm" no nome.
import { z } from 'zod';

/**
 * 2: vias, amarração, pontos fixos e calibração de foto.
 * 3: cor e etiqueta de objeto, pavimento, linhas com estilo e curva, grade, dados da ocorrência e estilos da imagem.
 */
export const VERSAO_DO_FORMATO = 3;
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

/** Medida de uma amarração. É sempre digitada; o zero vale para o vestígio que está em cima da linha de referência. */
const medidaDaAmarracao = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('aferida'), valor: numero.nonnegative(), casas: z.number().int().min(0).max(4) }),
  z.object({ tipo: z.literal('informada'), valor: numero.nonnegative(), casas: z.number().int().min(0).max(4), fonte: z.string().trim().min(1).max(120) }),
]);

/** Prende uma ponta a um ponto notável de outro elemento (canto, centro, pé da perpendicular…). */
const ancora = z.object({ id: z.string(), ponto: z.string() });
const ponta = ponto.extend({ ancora: ancora.optional() });

const comum = { id: z.string().min(1), grupo: z.string().optional(), travado: z.boolean().default(false) };
export const CORES = ['preto', 'cinza', 'vermelho', 'azul', 'verde', 'laranja'] as const;
const cor = z.enum(CORES).default('preto');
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

/** Cores com nome: o nome vai para a legenda, e por isso o croqui continua valendo em preto e branco. */
export const CORES_DE_OBJETO = ['branco', 'preto', 'prata', 'cinza', 'vermelho', 'azul', 'verde', 'amarelo', 'laranja', 'marrom'] as const;

const aparencia = {
  /** Sem cor, o objeto sai só em traço. */
  cor: z.enum(CORES_DE_OBJETO).optional(),
  /** O que está escrito no objeto, como o número da placa de velocidade. */
  escrito: z.string().max(6).optional(),
};

/** Identificação de um objeto que não é vestígio, como V1 num veículo. */
const etiqueta = z.object({
  texto: z.string().trim().min(1).max(5),
  /** Vazia, a legenda descreve sozinha: nome, cor e posição escolhidos pelo Perito. */
  descricao: z.string().max(200).default(''),
  /** Onde ela fica, em milímetros de papel a partir do centro do objeto. */
  dx: numero.default(0),
  dy: numero.default(0),
});

const simbolo = z.object({ ...comum, tipo: z.literal('simbolo'), simbolo: z.string(), ...objeto, ...aparencia, etiqueta: etiqueta.optional() });

/**
 * Como o vestígio foi localizado. O lugar dele no desenho sai daqui: das distâncias a dois pontos fixos, ou de x e y
 * a partir de um. Só ficam gravados os números digitados.
 */
const amarracao = z.object({
  tipo: z.enum(['triangulacao', 'coordenadas']),
  /** Pontos fixos usados: dois na triangulação, um nas coordenadas. */
  refs: z.array(z.string()).min(1).max(2),
  medidas: z.tuple([medidaDaAmarracao, medidaDaAmarracao]),
  /** Qual dos lugares possíveis o Perito escolheu. Null enquanto ele não escolhe. */
  posicao: z.number().int().min(0).max(3).nullable(),
  /** Ponto do objeto que foi medido: o centro, um canto ou uma das duas pontas. */
  ponto: z.enum(['c', 'no', 'ne', 'se', 'so', 'n', 's']).default('c'),
});

const vestigio = z.object({
  ...comum,
  tipo: z.literal('vestigio'),
  numero: z.number().int().min(1).max(999),
  descricao: z.string().max(200),
  /** Vazio quando é só o marcador numerado. */
  simbolo: z.string().nullable(),
  ...objeto,
  ...aparencia,
  /** Onde fica o número, em milímetros de papel a partir do vestígio. */
  marcadorMm: z.object({ dx: numero, dy: numero }),
  /** O que a trena alcança além do centro: os cantos de um veículo, as pontas de uma marca comprida. */
  medir: z.enum(['centro', 'cantos', 'pontas']).default('centro'),
  amarracao: amarracao.optional(),
});

/** Ponto fixo do local (quina, poste, meio-fio), de onde se amarram os vestígios. Tem letra, e não número. */
const referencia = z.object({
  ...comum,
  tipo: z.literal('referencia'),
  letra: z.string().trim().min(1).max(3),
  descricao: z.string().max(200),
  x: numero,
  y: numero,
  ancora: ancora.optional(),
  marcadorMm: z.object({ dx: numero, dy: numero }),
});

export const PAVIMENTOS = ['asfalto', 'calcamento', 'terra', 'ciclovia'] as const;
export const DIVISORIAS = ['nenhuma', 'tracejada', 'continua', 'dupla', 'continua-tracejada', 'tracejada-continua'] as const;
export const MEDIDAS_DE_VIA = ['largura', 'transversal', 'canteiro', 'raio', 'ilha', 'anel', 'margem'] as const;

const via = z.object({
  ...comum,
  tipo: z.literal('via'),
  forma: z.enum(['reta', 'curva', 'cruzamento', 't', 'rotatoria']),
  x: numero,
  y: numero,
  giro: numero.default(0),
  /**
   * Quanto de cada braço foi desenhado, do centro até a ponta. É só o recorte: a via continua no local. Só a rotatória
   * pode não ter nenhum.
   */
  bracos: z.array(positivo).max(4),
  /** Largura de cada pista, de meio-fio a meio-fio. */
  largura: positivo,
  /** Largura da via que cruza. */
  transversal: positivo,
  /** Largura do canteiro central. Zero quando não há. */
  canteiro: numero.nonnegative().default(0),
  /** Raio da curva, no eixo da pista. */
  raio: positivo.default(30),
  /** Diâmetro da ilha da rotatória e largura da pista em volta dela. */
  ilha: positivo.default(10),
  anel: positivo.default(6),
  /** O que há além da pista, e a largura disso em cada lado. */
  beira: z.enum(['nenhuma', 'calcada', 'acostamento']).default('nenhuma'),
  margem: positivo.default(2),
  /** Curva: quanto a via vira. Cruzamento e T: ângulo entre as vias. */
  angulo: numero.min(10).max(180).default(90),
  /** Raio do meio-fio nas esquinas. */
  esquina: numero.nonnegative().default(4),
  /** Faixas em cada pista. */
  faixas: z.number().int().min(1).max(6).default(2),
  maoUnica: z.boolean().default(false),
  /** A mista permite ultrapassar só de um lado: o nome diz a linha de cima e depois a de baixo, com a via deitada. */
  divisoria: z.enum(DIVISORIAS).default('nenhuma'),
  pavimento: z.enum(PAVIMENTOS).default('asfalto'),
  medidas: z.partialRecord(z.enum(MEDIDAS_DE_VIA), esquemaMedida).default({}),
  mostrarMedidas: z.boolean().default(true),
}).refine((v) => v.forma === 'rotatoria' || v.bracos.length >= 2, 'faltam braços');

const cota = z.object({
  ...comum,
  tipo: z.literal('cota'),
  a: ponta,
  b: ponta,
  /** Distância da linha de cota até os pontos medidos, em milímetros de papel. */
  afastamentoMm: numero.default(0),
  medida: esquemaMedida,
  /** A medida que calibra uma foto pode ficar fora da imagem. Ela continua valendo. */
  mostrar: z.boolean().default(true),
});

/** O que a linha representa. Fora o traço, todos têm a largura do local, em metros. */
export const ESTILOS_DE_LINHA = ['traco', 'muro', 'cerca', 'defensa', 'pneu', 'sulco'] as const;

const linha = z.object({
  ...comum,
  tipo: z.literal('linha'),
  estilo: z.enum(ESTILOS_DE_LINHA).default('traco'),
  pontos: z.array(ponto).min(2).max(5000),
  livre: z.boolean().default(false),
  /** Passa pelos pontos em curva, e não em quinas. */
  curva: z.boolean().default(false),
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
  cor,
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
  /** Em perspectiva a distância muda com a profundidade: não há dois pontos que calibrem a foto inteira. */
  perspectiva: z.boolean().default(false),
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
  referencia,
  via,
]);

export const TIPOS_DE_CROQUI = ['interno', 'via', 'veiculo', 'corpo', 'trajetoria', 'externo', 'branco'] as const;
/** De baixo para cima. Os vestígios ficam por cima de tudo. */
export const CAMADAS = ['base', 'paredes', 'objetos', 'desenhos', 'medidas', 'vestigios'] as const;

/** Dados do caso, para o cabeçalho do PDF. Só ficam no aparelho e no arquivo .croqui. */
export const CAMPOS_DOS_DADOS = ['referencia', 'data', 'local', 'municipio', 'tempo', 'luz', 'perito'] as const;
const campoDosDados = z.string().max(160).default('');
const dados = z.object({
  referencia: campoDosDados,
  data: campoDosDados,
  local: campoDosDados,
  municipio: campoDosDados,
  tempo: campoDosDados,
  luz: campoDosDados,
  perito: campoDosDados,
});
export const ESTILOS_DA_IMAGEM = ['tecnico', 'realista', 'mao'] as const;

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
  /** Quadriculado de apoio. O lado do quadrado é em metros; null escolhe sozinho um valor redondo. */
  grade: z.object({ mostrar: z.boolean(), grudar: z.boolean(), lado: positivo.max(1000).nullable() }).default({ mostrar: false, grudar: false, lado: null }),
  dados: dados.default({ referencia: '', data: '', local: '', municipio: '', tempo: '', luz: '', perito: '' }),
  camadas: z.object({
    base: estadoDaCamada,
    paredes: estadoDaCamada,
    objetos: estadoDaCamada,
    desenhos: estadoDaCamada,
    vestigios: estadoDaCamada,
    medidas: estadoDaCamada,
  }),
  elementos: z.array(esquemaElemento).max(5000),
  saida: z.object({
    titulo: z.boolean(),
    legenda: z.boolean(),
    pretoBranco: z.boolean(),
    /** Linhas dos pontos fixos até os vestígios amarrados. */
    amarracao: z.boolean().default(true),
    estilo: z.enum(ESTILOS_DA_IMAGEM).default('tecnico'),
    grade: z.boolean().default(false),
    transparente: z.boolean().default(false),
  }),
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
export type Referencia = z.infer<typeof referencia>;
export type Via = z.infer<typeof via>;
export type MedidaDaVia = (typeof MEDIDAS_DE_VIA)[number];
export type Amarracao = z.infer<typeof amarracao>;
export type MedidaDaAmarracao = z.infer<typeof medidaDaAmarracao>;
export type Elemento = z.infer<typeof esquemaElemento>;
export type TipoDeElemento = Elemento['tipo'];
export type Croqui = z.infer<typeof esquemaCroqui>;
export type TipoDeCroqui = Croqui['tipo'];
export type Camada = (typeof CAMADAS)[number];
export type Cor = Linha['cor'];
export type EspessuraDeLinha = Linha['espessura'];
export type EstiloDaLinha = Linha['estilo'];
export type CorDeObjeto = (typeof CORES_DE_OBJETO)[number];
export type Etiqueta = z.infer<typeof etiqueta>;
export type Pavimento = Via['pavimento'];
export type Dados = z.infer<typeof dados>;
export type CampoDosDados = (typeof CAMPOS_DOS_DADOS)[number];
export type Grade = Croqui['grade'];
export type EstiloDaImagem = Croqui['saida']['estilo'];

/** Elementos com centro, tamanho e giro próprios. */
export type Objeto = SimboloNoCroqui | Vestigio | Forma | Imagem;

export const CAMADA_DO_TIPO: Record<TipoDeElemento, Camada> = {
  imagem: 'base',
  via: 'base',
  parede: 'paredes',
  abertura: 'paredes',
  simbolo: 'objetos',
  linha: 'desenhos',
  forma: 'desenhos',
  vestigio: 'vestigios',
  cota: 'medidas',
  texto: 'medidas',
  norte: 'medidas',
  referencia: 'medidas',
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
