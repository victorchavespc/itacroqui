// Quanto espaço cada elemento ocupa, contando textos, marcadores e cotas. É o que faz a folha crescer.
import { ligacoes } from './amarracao.ts';
import { type Caixa, caixaDosPontos, cantosGirados, crescerCaixa, girar, type Ponto, soma, unirCaixas, vezes } from './geometria.ts';
import { fontesInformadas, medidaNoDesenho, mostraAmarracao, temEscala, textoDaMedida } from './medidas.ts';
import { caminhoDaLinha, larguraDaLinha } from './linhas.ts';
import {
  type Ambiente,
  caixaDaEtiqueta,
  caixaDaLetra,
  cantosDoTexto,
  centroDoMarcador,
  COTA_TEXTO_MM,
  desenhoDaCota,
  desenhoDaCotaDaParede,
  type DesenhoDaCota,
  desenhoDaMedidaDaVia,
  LINHA_MM,
  MARCADOR_MM,
  medidasDoTexto,
  NORTE_MM,
  tamanhoDesenhado,
} from './papel.ts';
import { corpoDaParede, pontoNaParede, paraFora } from './paredes.ts';
import { type Croqui, type Elemento, type MedidaDaVia, type Parede, type Via, visivel } from './tipos.ts';
import { caixaDaVia, lugaresDasMedidas } from './vias.ts';

/** Cantos do desenho do objeto, já com o tamanho mínimo de vestígio. */
export function cantosDoObjeto(
  e: { x: number; y: number; giro: number; largura: number; altura: number; simbolo?: string | null },
  amb: Ambiente,
): Ponto[] {
  const t = tamanhoDesenhado({ simbolo: e.simbolo ?? null, largura: e.largura, altura: e.altura }, amb);
  return cantosGirados(e, t.largura, t.altura, e.giro);
}

function pontosDaCota(d: DesenhoDaCota, texto: string, amb: Ambiente): Ponto[] {
  return [d.p, d.q, ...d.chamadas.flat(), ...cantosDoTexto(d.texto, amb.medirTexto(texto, COTA_TEXTO_MM, 600), COTA_TEXTO_MM, d.giro, amb.mm)];
}

/** Cantos do retângulo que contém a seta e a letra N. */
export function cantosDoNorte(e: Ponto & { giro: number }, mm: number): Ponto[] {
  const { raio, topo } = NORTE_MM;
  const centro = soma(e, girar({ x: 0, y: ((raio - topo) / 2) * mm }, e.giro));
  return cantosGirados(centro, 2 * raio * mm, (raio + topo) * mm, e.giro);
}

/** Medidas da via que aparecem na imagem, com o texto de cada uma. */
export function medidasMostradas(croqui: Croqui, v: Via, mm: number): { campo: MedidaDaVia; d: DesenhoDaCota; texto: string; raio: boolean }[] {
  if (!v.mostrarMedidas || !croqui.camadas.medidas.visivel) return [];
  return lugaresDasMedidas(v).flatMap((l) => {
    const medida = v.medidas[l.campo];
    const t = medida && medida.tipo !== 'calculada' ? textoDaMedida(medida, 0, false, fontesInformadas(croqui), mm) : null;
    const raio = l.campo === 'raio';
    return t ? [{ campo: l.campo, d: desenhoDaMedidaDaVia(l, mm), texto: raio ? `R = ${t.texto}` : t.texto, raio }] : [];
  });
}

export function caixaDoElemento(croqui: Croqui, e: Elemento, amb: Ambiente): Caixa | null {
  const { mm } = amb;
  switch (e.tipo) {
    case 'parede': {
      const pontos: Ponto[] = [...corpoDaParede(e)];
      if (e.mostrarMedida) {
        const t = textoDaMedida(e.medida, medidaNoDesenho(e), temEscala(croqui), fontesInformadas(croqui), mm);
        if (t) pontos.push(...pontosDaCota(desenhoDaCotaDaParede(e, mm), t.texto, amb));
      }
      return caixaDosPontos(pontos);
    }
    case 'abertura': {
      const w = croqui.elementos.find((x): x is Parede => x.id === e.parede && x.tipo === 'parede');
      if (!w) return null;
      const a = pontoNaParede(w, e.posicao - e.largura / 2);
      const b = pontoNaParede(w, e.posicao + e.largura / 2);
      const fora = vezes(paraFora(w), w.espessura);
      return caixaDosPontos([a, b, soma(a, fora), soma(b, fora)]);
    }
    case 'cota': {
      const t = textoDaMedida(e.medida, medidaNoDesenho(e), temEscala(croqui), fontesInformadas(croqui), mm);
      // Medida sem valor ou escondida não vai para a imagem, então não ocupa lugar nela.
      return t && e.mostrar ? caixaDosPontos(pontosDaCota(desenhoDaCota(e, mm), t.texto, amb)) : null;
    }
    case 'vestigio': {
      const m = centroDoMarcador(e, mm);
      const r = MARCADOR_MM * mm;
      const marcador: Caixa = { x: m.x - r, y: m.y - r, largura: 2 * r, altura: 2 * r };
      const caixas = e.simbolo === null ? [marcador] : [marcador, caixaDosPontos(cantosDoObjeto(e, amb))];
      if (mostraAmarracao(croqui, e)) for (const l of ligacoes(croqui.elementos, e)) caixas.push(caixaDosPontos([l.de, l.ate]));
      return unirCaixas(caixas);
    }
    case 'referencia':
      return unirCaixas([caixaDosPontos([e]), caixaDaLetra(e, mm)]);
    case 'via':
      return unirCaixas([caixaDaVia(e), ...medidasMostradas(croqui, e, mm).map((m) => caixaDosPontos(pontosDaCota(m.d, m.texto, amb)))]);
    case 'simbolo': {
      const etiqueta = caixaDaEtiqueta(e, amb);
      return unirCaixas([caixaDosPontos(cantosDoObjeto(e, amb)), ...(etiqueta ? [etiqueta] : [])]);
    }
    case 'forma':
      return crescerCaixa(caixaDosPontos(cantosGirados(e, e.largura, e.altura, e.giro)), (LINHA_MM[e.espessura] / 2) * mm);
    case 'imagem':
      return caixaDosPontos(cantosGirados(e, e.largura, e.altura, e.giro));
    case 'linha':
      return crescerCaixa(caixaDosPontos(caminhoDaLinha(e)), Math.max(larguraDaLinha(e, mm) / 2, (e.seta === 'nenhuma' ? 0 : 1.6) * mm));
    case 'texto': {
      const t = medidasDoTexto(e, amb);
      return caixaDosPontos(cantosGirados(e, t.largura, t.altura, e.giro));
    }
    case 'norte':
      return caixaDosPontos(cantosDoNorte(e, mm));
  }
}

/** Espaço ocupado por tudo o que está visível. Null no croqui vazio. */
export function caixaDoConteudo(croqui: Croqui, amb: Ambiente): Caixa | null {
  const caixas = croqui.elementos.flatMap((e) => {
    const c = visivel(croqui, e) ? caixaDoElemento(croqui, e, amb) : null;
    return c ? [c] : [];
  });
  return unirCaixas(caixas);
}
