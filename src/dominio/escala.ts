// Papel e escala. A folha tem sempre 160 mm de largura no Word; o que muda é quantos metros cabem nela.
import { type Caixa, centroDaCaixa, contemCaixa, unirCaixas } from './geometria.ts';
import { comUnidade, escreverCurto } from './numeros.ts';

/** Largura da imagem no Word: a área útil de uma página A4 com margens de 3 cm e 2 cm. */
export const LARGURA_MM = 160;
export const DPI = 300;
/** 16 cm a 300 pontos por polegada. */
export const LARGURA_PX = Math.round((LARGURA_MM / 25.4) * DPI);
/** Margem branca em volta do desenho. */
export const MARGEM_MM = 6;
/** Altura máxima do desenho, para a imagem com legenda e título ainda caber numa página. */
export const ALTURA_MAXIMA_MM = 170;
export const ALTURA_MINIMA_MM = 50;

/** Quantos metros do local correspondem a um milímetro de papel. */
export const metrosPorMm = (folha: Pick<Caixa, 'largura'>): number => folha.largura / LARGURA_MM;

/**
 * Tamanho do conteúdo quando cada milímetro de papel vale `mm` metros. Textos e cotas têm tamanho fixo no
 * papel, então ocupam mais metros quando a folha mostra uma área maior.
 */
export type MedirConteudo = (mm: number) => Caixa | null;

function folhaPara(caixa: Caixa, mmInicial: number, medir: MedirConteudo): Caixa {
  let mm = mmInicial;
  let conteudo = caixa;
  for (let i = 0; i < 40; i++) {
    const margem = 2 * MARGEM_MM * mm;
    const novo = Math.max((conteudo.largura + margem) / LARGURA_MM, (conteudo.altura + margem) / ALTURA_MAXIMA_MM);
    const parou = Math.abs(novo - mm) <= mm * 1e-9;
    mm = novo;
    conteudo = medir(mm) ?? conteudo;
    if (parou) break;
  }
  const centro = centroDaCaixa(conteudo);
  const largura = LARGURA_MM * mm;
  const altura = Math.max(conteudo.altura + 2 * MARGEM_MM * mm, ALTURA_MINIMA_MM * mm);
  return { x: centro.x - largura / 2, y: centro.y - altura / 2, largura, altura };
}

/** Folha justa ao desenho, com margem igual dos lados. */
export function ajustarFolha(folha: Caixa, medir: MedirConteudo): Caixa {
  const conteudo = medir(metrosPorMm(folha));
  return conteudo ? folhaPara(conteudo, metrosPorMm(folha), medir) : folha;
}

/** Aumenta a folha só quando o desenho passa das margens. Nunca encolhe, para a tela não ficar pulando. */
export function crescerFolha(folha: Caixa, medir: MedirConteudo): Caixa {
  const mm = metrosPorMm(folha);
  const util: Caixa = {
    x: folha.x + MARGEM_MM * mm,
    y: folha.y + MARGEM_MM * mm,
    largura: folha.largura - 2 * MARGEM_MM * mm,
    altura: folha.altura - 2 * MARGEM_MM * mm,
  };
  const conteudo = medir(mm);
  if (!conteudo || contemCaixa(util, conteudo, mm * 0.05)) return folha;
  const juntar: MedirConteudo = (novo) => {
    const c = medir(novo);
    return c ? unirCaixas([util, c]) : util;
  };
  return folhaPara(unirCaixas([util, conteudo])!, mm, juntar);
}

export interface BarraDeEscala {
  /** Metros de cada um dos dois trechos. */
  trecho: number;
  /** Milímetros de papel de cada trecho. */
  trechoMm: number;
  rotulos: [string, string, string];
}

const REDONDOS = [1, 2, 5];

/** Barra de dois trechos com números redondos, entre 3 e 7 cm no papel. */
export function barraDeEscala(folha: Pick<Caixa, 'largura'>): BarraDeEscala {
  const mm = metrosPorMm(folha);
  let trecho = 0.001;
  busca: for (let potencia = -3; potencia <= 5; potencia++) {
    for (const r of REDONDOS) {
      const candidato = r * 10 ** potencia;
      if ((2 * candidato) / mm > 70) break busca;
      trecho = candidato;
    }
  }
  const total = 2 * trecho;
  const [fator, unidade] = total >= 2000 ? [1000, 'km'] : total < 0.1 ? [0.001, 'mm'] : total < 1 ? [0.01, 'cm'] : [1, 'm'];
  return {
    trecho,
    trechoMm: trecho / mm,
    rotulos: ['0', escreverCurto(trecho / fator), comUnidade(escreverCurto(total / fator), unidade)],
  };
}
