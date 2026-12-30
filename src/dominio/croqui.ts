// Operações sobre o croqui. Todas recebem um croqui e devolvem outro; nenhuma altera o que recebeu.
import { acompanhar, presoPelaAmarracao } from './acompanhar.ts';
import { eixoDaReferencia, proximaLetra } from './amarracao.ts';
import { calibrar, fotoDaCota } from './calibracao.ts';
import { caixaDoConteudo, caixaDoElemento } from './caixas.ts';
import { ajustarFolha, crescerFolha, metrosPorMm } from './escala.ts';
import {
  caixaDosPontos,
  cantosDaCaixa,
  centroDaCaixa,
  dentroDoPoligono,
  direcao,
  distancia,
  distanciaAoSegmento,
  girar,
  mesmoPonto,
  normalizarGraus,
  type Ponto,
  soma,
  sub,
  unirCaixas,
  vezes,
} from './geometria.ts';
import { medidaNoDesenho } from './medidas.ts';
import { acompanharFolha, proximaEtiqueta } from './etiquetas.ts';
import { type Ambiente, grausLegiveis } from './papel.ts';
import {
  acompanharAberturas,
  definirComprimento,
  ESPESSURA_PADRAO,
  espessuraParaFora,
  ladoEmComum,
  moverParedes,
  paredesGiraveis,
  paredesLigadas,
  pontasPorFora,
  prenderNaParede,
  voltaFechada,
} from './paredes.ts';
import {
  type Cota,
  type Croqui,
  doTipo,
  ehObjeto,
  type Elemento,
  type Medida,
  type Parede,
  podeMexer,
  type TipoDeCroqui,
  type Vestigio,
  VERSAO_DO_FORMATO,
} from './tipos.ts';
import { proximoNumero, renumerar } from './vestigios.ts';

export function novoId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
}

const CALCULADA: Medida = { tipo: 'calculada' };
const CAMADA_ABERTA = { visivel: true, travada: false };

export function criarCroqui(tipo: TipoDeCroqui, titulo: string): Croqui {
  const agora = new Date().toISOString();
  return {
    versao: VERSAO_DO_FORMATO,
    id: novoId(),
    titulo,
    tipo,
    criadoEm: agora,
    alteradoEm: agora,
    emEscala: false,
    folha: { x: 0, y: 0, largura: 6.4, altura: 4.8 },
    numeracaoTravada: false,
    camadas: {
      base: CAMADA_ABERTA,
      paredes: CAMADA_ABERTA,
      objetos: CAMADA_ABERTA,
      desenhos: CAMADA_ABERTA,
      vestigios: CAMADA_ABERTA,
      medidas: CAMADA_ABERTA,
    },
    grade: { mostrar: false, grudar: false, lado: null },
    dados: { referencia: '', data: '', local: '', municipio: '', tempo: '', luz: '', perito: '' },
    elementos: [],
    saida: { titulo: true, legenda: true, pretoBranco: false, amarracao: true, estilo: 'tecnico', grade: false, transparente: false },
  };
}

type AmbienteSemEscala = Omit<Ambiente, 'mm'>;
const naEscala = (croqui: Croqui, mm: number, amb: AmbienteSemEscala): Croqui => acompanharFolha(croqui, metrosPorMm(croqui.folha), mm, amb);
const medidor = (croqui: Croqui, amb: AmbienteSemEscala) => (mm: number) => caixaDoConteudo(naEscala(croqui, mm, amb), { ...amb, mm });
const comFolha = (croqui: Croqui, folha: Croqui['folha'], amb: AmbienteSemEscala): Croqui => ({ ...naEscala(croqui, metrosPorMm(folha), amb), folha });

/** Depois de cada mudança: cotas e vestígios amarrados acompanham, vestígios se renumeram e a folha cresce se for preciso. */
export function arrumar(croqui: Croqui, amb: AmbienteSemEscala): Croqui {
  const c = renumerar(acompanhar(croqui));
  const folha = crescerFolha(c.folha, medidor(c, amb));
  return { ...comFolha(c, folha, amb), alteradoEm: new Date().toISOString() };
}

/** Deixa a folha justa ao desenho. Usada ao criar e ao exportar. */
export function ajustarAoDesenho(croqui: Croqui, amb: AmbienteSemEscala): Croqui {
  const folha = ajustarFolha(croqui.folha, medidor(croqui, amb));
  const igual = (['x', 'y', 'largura', 'altura'] as const).every((k) => Math.abs(folha[k] - croqui.folha[k]) < 1e-6);
  return igual ? croqui : comFolha(croqui, folha, amb);
}

export const achar = (croqui: Croqui, id: string): Elemento | undefined => croqui.elementos.find((e) => e.id === id);

export function trocar<T extends Elemento>(croqui: Croqui, id: string, mudar: (e: T) => T): Croqui {
  return { ...croqui, elementos: croqui.elementos.map((e) => (e.id === id ? mudar(e as T) : e)) };
}

export const inserir = (croqui: Croqui, novos: readonly Elemento[]): Croqui => ({ ...croqui, elementos: [...croqui.elementos, ...novos] });

export function trocarParedes(croqui: Croqui, paredes: readonly Parede[]): Croqui {
  const antes = doTipo(croqui.elementos, 'parede');
  const novas = new Map<string, Elemento>(paredes.map((w) => [w.id, w]));
  for (const o of acompanharAberturas(doTipo(croqui.elementos, 'abertura'), antes, paredes)) novas.set(o.id, o);
  return { ...croqui, elementos: croqui.elementos.map((e) => novas.get(e.id) ?? e) };
}

/** A parede que sai de um ponto e vai até outro, ainda fora do croqui. */
export function novaParede(paredes: readonly Parede[], de: Ponto, ate: Ponto): Parede {
  const [a, b] = pontasPorFora(paredes, de, ate);
  // Continua a mesma face quando a parede nasce na ponta de outra.
  const anterior = paredes.find((w) => mesmoPonto(w.b, de));
  const [espessura, lado] = [anterior?.espessura ?? ESPESSURA_PADRAO, anterior?.lado ?? 1];
  return { id: novoId(), tipo: 'parede', a, b, espessura, lado, medida: CALCULADA, mostrarMedida: false, travado: false };
}

/** Desenha uma parede de um ponto a outro. Quando ela fecha um cômodo, acerta a espessura de todas. */
export function criarParede(croqui: Croqui, de: Ponto, ate: Ponto): { croqui: Croqui; parede: Parede; fechou: boolean } {
  const paredes = doTipo(croqui.elementos, 'parede');
  const parede = novaParede(paredes, de, ate);
  const comum = ladoEmComum([...paredes, parede], parede.id);
  const com = inserir(croqui, comum ? [parede, { ...parede, ...comum, id: novoId() }] : [parede]);
  const todas = doTipo(com.elementos, 'parede');
  const fechou = voltaFechada(todas, parede.id) !== null;
  return { croqui: fechou ? trocarParedes(com, espessuraParaFora(todas, parede.id)) : com, parede, fechou };
}

/** Apaga elementos e o que não existe sem eles: portas da parede apagada, cotas e amarrações presas ao que sumiu. */
export function remover(croqui: Croqui, ids: readonly string[]): Croqui {
  const fora = new Set(ids);
  for (const e of croqui.elementos) if (e.tipo === 'abertura' && fora.has(e.parede)) fora.add(e.id);
  for (const e of croqui.elementos) {
    if (e.tipo === 'cota' && ((e.a.ancora && fora.has(e.a.ancora.id)) || (e.b.ancora && fora.has(e.b.ancora.id)))) fora.add(e.id);
  }
  const elementos = croqui.elementos.flatMap((e): Elemento[] => {
    if (fora.has(e.id)) return [];
    if (e.tipo === 'vestigio' && e.amarracao?.refs.some((id) => fora.has(id))) return [semAmarracao(e)];
    // O ponto fixo continua onde estava, sem a quina que o segurava.
    if (e.tipo === 'referencia' && e.ancora && fora.has(e.ancora.id)) return [{ ...e, ancora: undefined }];
    return [e];
  });
  return { ...croqui, elementos };
}

export function semAmarracao(v: Vestigio): Vestigio {
  const { amarracao: _, ...resto } = v;
  return resto;
}

/** Inclui na seleção todos os elementos dos mesmos grupos. */
export function comGrupo(croqui: Croqui, ids: readonly string[]): string[] {
  const grupos = new Set(croqui.elementos.filter((e) => ids.includes(e.id) && e.grupo).map((e) => e.grupo));
  if (grupos.size === 0) return [...ids];
  const juntos = croqui.elementos.filter((e) => ids.includes(e.id) || (e.grupo && grupos.has(e.grupo))).map((e) => e.id);
  return juntos;
}

function moverUm(e: Elemento, d: Ponto): Elemento {
  if (ehObjeto(e) || e.tipo === 'texto' || e.tipo === 'norte' || e.tipo === 'via' || e.tipo === 'referencia') return { ...e, x: e.x + d.x, y: e.y + d.y };
  if (e.tipo === 'linha') return { ...e, pontos: e.pontos.map((p) => soma(p, d)) };
  if (e.tipo === 'cota') {
    return { ...e, a: e.a.ancora ? e.a : { ...e.a, ...soma(e.a, d) }, b: e.b.ancora ? e.b : { ...e.b, ...soma(e.b, d) } };
  }
  return e;
}

export interface Movimento {
  croqui: Croqui;
  /** Paredes com medida digitada que impediram o movimento. */
  impedidas: Parede[];
}

export function mover(croqui: Croqui, ids: readonly string[], d: Ponto): Movimento {
  const moveis = ids.filter((id) => {
    const e = achar(croqui, id);
    return e && podeMexer(croqui, e);
  });
  const idsParede = moveis.filter((id) => achar(croqui, id)?.tipo === 'parede');
  let c = croqui;
  if (idsParede.length > 0) {
    const r = moverParedes(doTipo(croqui.elementos, 'parede'), idsParede, d);
    if (r.impedidas.length > 0) return { croqui, impedidas: r.impedidas };
    c = trocarParedes(croqui, r.paredes);
  }
  const conjunto = new Set(moveis);
  return { croqui: { ...c, elementos: c.elementos.map((e) => (conjunto.has(e.id) ? moverUm(e, d) : e)) }, impedidas: [] };
}

/** Gira os elementos em torno do centro da seleção. Um objeto sozinho gira no lugar. */
export function girarElementos(croqui: Croqui, ids: readonly string[], graus: number, amb: Ambiente): Croqui {
  const alvos = croqui.elementos.filter((e) => ids.includes(e.id) && podeMexer(croqui, e));
  if (alvos.length === 0) return croqui;
  const paredes = paredesGiraveis(doTipo(croqui.elementos, 'parede'), ids);
  const giraveis = new Set(alvos.filter((e) => (e.tipo === 'parede' ? paredes.has(e.id) : e.tipo !== 'abertura')).map((e) => e.id));
  const unico = alvos.length === 1 ? alvos[0]! : null;
  const centro =
    unico && 'x' in unico
      ? { x: unico.x, y: unico.y }
      : centroDaCaixa(unirCaixas(alvos.flatMap((e) => caixaDoElemento(croqui, e, amb) ?? [])) ?? { x: 0, y: 0, largura: 0, altura: 0 });
  const gira = (p: Ponto) => girar(p, graus, centro);
  return {
    ...croqui,
    elementos: croqui.elementos.map((e): Elemento => {
      if (!giraveis.has(e.id)) return e;
      if (e.tipo === 'parede') return { ...e, a: gira(e.a), b: gira(e.b) };
      if (e.tipo === 'linha') return { ...e, pontos: e.pontos.map(gira) };
      if (e.tipo === 'cota') return { ...e, a: e.a.ancora ? e.a : { ...e.a, ...gira(e.a) }, b: e.b.ancora ? e.b : { ...e.b, ...gira(e.b) } };
      if (e.tipo === 'referencia') return { ...e, ...gira(e) };
      if ('x' in e) return { ...e, ...gira(e), giro: normalizarGraus(e.giro + graus) };
      return e;
    }),
  };
}

/**
 * Gira o desenho inteiro, travado ou não. O norte gira junto, porque aponta para um lugar do local. Devolve null
 * quando há vestígio amarrado pela horizontal do croqui: girar mudaria o lugar dele.
 */
export function girarDesenho(croqui: Croqui, graus: number): Croqui | null {
  const pelaFolha = doTipo(croqui.elementos, 'vestigio').some((v) => {
    const r = v.amarracao?.tipo === 'coordenadas' ? achar(croqui, v.amarracao.refs[0]!) : undefined;
    return r?.tipo === 'referencia' && eixoDaReferencia(croqui.elementos, r).ao === 'folha';
  });
  if (pelaFolha) return null;
  const { folha } = croqui;
  const centro = { x: folha.x + folha.largura / 2, y: folha.y + folha.altura / 2 };
  const gira = <T extends Ponto>(p: T): T => ({ ...p, ...girar(p, graus, centro) });
  const lado = (d: { dx: number; dy: number }) => {
    const { x, y } = girar({ x: d.dx, y: d.dy }, graus);
    return { dx: x, dy: y };
  };
  return {
    ...croqui,
    elementos: croqui.elementos.map((e): Elemento => {
      switch (e.tipo) {
        case 'parede':
        case 'cota':
          return { ...e, a: gira(e.a), b: gira(e.b) };
        case 'linha':
          return { ...e, pontos: e.pontos.map(gira) };
        case 'abertura':
          return e;
        case 'texto':
          // Texto na horizontal continua na horizontal; o que acompanha uma via gira com ela, sem ficar de cabeça para baixo.
          return { ...gira(e), giro: e.giro === 0 ? 0 : grausLegiveis(e.giro + graus) };
        case 'referencia':
          return { ...gira(e), marcadorMm: lado(e.marcadorMm) };
        default: {
          const novo = { ...gira(e), giro: normalizarGraus(e.giro + graus) };
          if (novo.tipo === 'vestigio') return { ...novo, marcadorMm: lado(novo.marcadorMm) };
          if (novo.tipo === 'simbolo' && novo.etiqueta) return { ...novo, etiqueta: { ...novo.etiqueta, ...lado(novo.etiqueta) } };
          return novo;
        }
      }
    }),
  };
}

/** Copia os elementos. A medida digitada não vai junto: ela vale para o que foi medido no local, e não para a cópia. */
export function duplicar(croqui: Croqui, ids: readonly string[], d: Ponto): { croqui: Croqui; novos: string[] } {
  const paredes = new Set(croqui.elementos.filter((e) => e.tipo === 'parede' && ids.includes(e.id)).map((e) => e.id));
  const alvos = croqui.elementos.filter((e) => ids.includes(e.id) || (e.tipo === 'abertura' && paredes.has(e.parede)));
  const novoPara = new Map(alvos.map((e) => [e.id, novoId()]));
  const grupoPara = new Map<string, string>();
  let numero = proximoNumero(croqui.elementos);
  const letras: Elemento[] = [];
  const etiquetas: Elemento[] = [];
  const copias = alvos.flatMap((e): Elemento[] => {
    const id = novoPara.get(e.id)!;
    const grupo = e.grupo ? (grupoPara.get(e.grupo) ?? grupoPara.set(e.grupo, novoId()).get(e.grupo)!) : undefined;
    const base = { ...e, id, travado: false, ...(grupo ? { grupo } : {}) };
    if (base.tipo === 'parede') return [{ ...base, medida: CALCULADA, mostrarMedida: false, a: soma(base.a, d), b: soma(base.b, d) }];
    if (base.tipo === 'abertura') {
      const mesma = novoPara.get(base.parede);
      if (mesma) return [{ ...base, parede: mesma }];
      const w = achar(croqui, base.parede) as Parede | undefined;
      if (!w) return [];
      const depois = prenderNaParede(w, base.posicao + base.largura * 1.25, base.largura);
      const antes = prenderNaParede(w, base.posicao - base.largura * 1.25, base.largura);
      return [{ ...base, posicao: Math.abs(depois - base.posicao) >= base.largura ? depois : antes }];
    }
    if (base.tipo === 'cota') {
      const ponta = (p: Cota['a']): Cota['a'] => {
        const alvo = p.ancora && novoPara.get(p.ancora.id);
        return alvo ? { ...p, ancora: { id: alvo, ponto: p.ancora!.ponto } } : { x: p.x + d.x, y: p.y + d.y };
      };
      return [{ ...base, medida: CALCULADA, a: ponta(base.a), b: ponta(base.b) }];
    }
    if (base.tipo === 'vestigio') return [moverUm(semAmarracao({ ...base, numero: numero++ }), d)];
    if (base.tipo === 'via') return [moverUm({ ...base, medidas: {} }, d)];
    if (base.tipo === 'referencia') {
      const copia = { ...base, letra: proximaLetra([...croqui.elementos, ...letras]), ancora: undefined };
      letras.push(copia);
      return [moverUm(copia, d)];
    }
    if (base.tipo === 'simbolo' && base.etiqueta) {
      const texto = proximaEtiqueta([...croqui.elementos, ...etiquetas], base.etiqueta.texto.replace(/\d+$/, ''));
      const copia = { ...base, etiqueta: { ...base.etiqueta, texto } };
      etiquetas.push(copia);
      return [moverUm(copia, d)];
    }
    return [moverUm(base, d)];
  });
  return { croqui: inserir(croqui, copias), novos: copias.filter((e) => e.tipo !== 'abertura' || !paredes.size).map((e) => e.id) };
}

/** Dá número a um objeto comum, que passa a contar como vestígio: entra na legenda e pode ser amarrado. */
export function numerar(croqui: Croqui, id: string, dados: Pick<Vestigio, 'descricao' | 'medir' | 'marcadorMm'>): Croqui {
  return trocarTipo(croqui, id, (e) => {
    if (e.tipo !== 'simbolo') return e;
    // Quem tem número não precisa da etiqueta: seriam dois sinais para a mesma coisa.
    const { etiqueta: _, ...objeto } = e;
    return { ...objeto, ...dados, tipo: 'vestigio', numero: proximoNumero(croqui.elementos) };
  });
}

/** Tira o número: o vestígio volta a ser um objeto comum. */
export function tirarNumero(croqui: Croqui, id: string): Croqui {
  return trocarTipo(croqui, id, (e) => {
    if (e.tipo !== 'vestigio' || e.simbolo === null) return e;
    const { id: mesmo, grupo, travado, simbolo, x, y, giro, largura, altura, espelhar, cor, escrito } = e;
    return { id: mesmo, ...(grupo ? { grupo } : {}), travado, tipo: 'simbolo', simbolo, x, y, giro, largura, altura, espelhar, ...(cor ? { cor } : {}), ...(escrito ? { escrito } : {}) };
  });
}

const trocarTipo = (croqui: Croqui, id: string, mudar: (e: Elemento) => Elemento): Croqui => ({
  ...croqui,
  elementos: croqui.elementos.map((e) => (e.id === id ? mudar(e) : e)),
});

export function agrupar(croqui: Croqui, ids: readonly string[]): Croqui {
  const grupo = novoId();
  return { ...croqui, elementos: croqui.elementos.map((e) => (ids.includes(e.id) ? { ...e, grupo } : e)) };
}

export function desagrupar(croqui: Croqui, ids: readonly string[]): Croqui {
  return {
    ...croqui,
    elementos: croqui.elementos.map((e) => {
      if (!ids.includes(e.id) || !e.grupo) return e;
      const { grupo: _, ...resto } = e;
      return resto as Elemento;
    }),
  };
}

export const travar = (croqui: Croqui, ids: readonly string[], travado: boolean): Croqui => ({
  ...croqui,
  elementos: croqui.elementos.map((e) => (ids.includes(e.id) ? { ...e, travado } : e)),
});

/** Leva para a frente ou para trás dos outros da mesma camada. */
export function ordenar(croqui: Croqui, ids: readonly string[], para: 'frente' | 'tras'): Croqui {
  const alvos = croqui.elementos.filter((e) => ids.includes(e.id));
  const resto = croqui.elementos.filter((e) => !ids.includes(e.id));
  return { ...croqui, elementos: para === 'frente' ? [...resto, ...alvos] : [...alvos, ...resto] };
}

/** Grava a medida de uma parede. Se foi digitada, o desenho passa a ter exatamente aquele tamanho. */
export function definirMedidaDaParede(croqui: Croqui, id: string, medida: Medida): Croqui {
  const comMedida = trocar<Parede>(croqui, id, (w) => ({ ...w, medida }));
  return medida.tipo === 'calculada' ? comMedida : redimensionar(comMedida, id, medida.valor);
}

/** Dá o comprimento à parede. O cômodo vizinho que andou inteiro leva o que está dentro dele. */
function redimensionar(croqui: Croqui, id: string, valor: number): Croqui {
  const antes = doTipo(croqui.elementos, 'parede');
  const depois = definirComprimento(antes, id, valor);
  const passos = new Map<string, Ponto>();
  antes.forEach((w, i) => {
    const [a, b] = [sub(depois[i]!.a, w.a), sub(depois[i]!.b, w.b)];
    if (Math.hypot(a.x, a.y) > 1e-9 && distancia(a, b) < 1e-9) passos.set(w.id, a);
  });
  const levados = new Map<string, Ponto>();
  for (const [parede, passo] of passos) {
    if (voltaFechada(antes, parede)?.ids.every((w) => passos.has(w))) conteudoDoComodo(croqui, parede).forEach((e) => levados.set(e, passo));
  }
  const c = trocarParedes(croqui, depois);
  return { ...c, elementos: c.elementos.map((e) => (levados.has(e.id) ? moverUm(e, levados.get(e.id)!) : e)) };
}

/**
 * Leva o desenho até a medida digitada numa cota, movendo o objeto preso a uma das pontas (ou a ponta solta).
 * Null quando as duas pontas estão em paredes: aí é a medida da parede que precisa mudar.
 */
export function ajustarDesenhoACota(croqui: Croqui, id: string): Croqui | null {
  const c = achar(croqui, id);
  if (c?.tipo !== 'cota' || c.medida.tipo === 'calculada') return null;
  const valor = c.medida.valor;
  const [ia, ib] = [c.a.ancora, c.b.ancora];
  if (fotoDaCota(croqui.elementos, c)) return acompanhar(calibrar(croqui, id, valor));
  const mesmo = ia && ia.id === ib?.id ? achar(croqui, ia.id) : undefined;
  // Medida de um lado ao outro do mesmo objeto: é o tamanho dele que muda.
  if (mesmo && ehObjeto(mesmo)) return podeMexer(croqui, mesmo) ? acompanhar(alargarObjeto(croqui, mesmo, c, valor)) : null;
  if (ia && ib && ia.id === ib.id && ['a', 'b'].includes(ia.ponto) && ['a', 'b'].includes(ib.ponto) && achar(croqui, ia.id)?.tipo === 'parede') {
    return acompanhar(redimensionar(croqui, ia.id, valor));
  }
  for (const lado of ['b', 'a'] as const) {
    const fixo = lado === 'b' ? c.a : c.b;
    const movel = c[lado];
    const destino = soma(fixo, vezes(direcao(fixo, movel), valor));
    const falta = sub(destino, movel);
    if (!movel.ancora) return trocar<Cota>(croqui, id, (e) => ({ ...e, [lado]: { ...destino } }));
    const alvo = achar(croqui, movel.ancora.id);
    if (!alvo || !podeMexer(croqui, alvo) || presoPelaAmarracao(croqui, alvo)) continue;
    if (!(ehObjeto(alvo) || alvo.tipo === 'linha' || (alvo.tipo === 'referencia' && !alvo.ancora))) continue;
    if (alvo.tipo === 'imagem' || fixo.ancora?.id === alvo.id) continue;
    return acompanhar(mover(croqui, comGrupo(croqui, [alvo.id]), falta).croqui);
  }
  return null;
}

/** Largura ou comprimento que faz a cota bater. Medida em diagonal, ou de objeto que não estica, muda os dois. */
function alargarObjeto(croqui: Croqui, e: Extract<Elemento, { largura: number; altura: number; giro: number }>, c: Cota, valor: number): Croqui {
  const f = valor / Math.max(1e-9, medidaNoDesenho(c));
  const d = girar(direcao(c.a, c.b), -e.giro);
  const [aoLongoDaLargura, aoLongoDaAltura] = [Math.abs(d.x) > 0.999, Math.abs(d.y) > 0.999];
  const [fl, fa] = aoLongoDaLargura ? [f, 1] : aoLongoDaAltura ? [1, f] : [f, f];
  return { ...croqui, elementos: croqui.elementos.map((x) => (x.id === e.id ? ({ ...x, largura: e.largura * fl, altura: e.altura * fa } as Elemento) : x)) };
}

/** A cota já tem a medida digitada no desenho? */
export const cotaAjustada = (c: Cota): boolean => c.medida.tipo !== 'calculada' && Math.abs(medidaNoDesenho(c) - c.medida.valor) < 0.0005;

/**
 * O cômodo de que a parede faz parte: as paredes, as portas e o que está dentro. O cômodo ao lado fica de fora.
 * Se as paredes não fecham uma volta, vale a casa inteira.
 */
export function conteudoDoComodo(croqui: Croqui, idParede: string): string[] {
  const todas = doTipo(croqui.elementos, 'parede');
  const volta = voltaFechada(todas, idParede);
  const cantos = volta?.cantos ?? cantosDaCaixa(caixaDosPontos(paredesLigadas(todas, idParede).flatMap((w) => [w.a, w.b])));
  const dentro = (p: Ponto) => dentroDoPoligono(p, cantos) || cantos.some((c, i) => distanciaAoSegmento(p, c, cantos[(i + 1) % cantos.length]!) < 0.03);
  const paredes = todas.filter((w) => volta?.ids.includes(w.id) || (dentro(w.a) && dentro(w.b)));
  const ids = croqui.elementos.filter((e) => {
    if (e.tipo === 'parede') return paredes.includes(e);
    if (e.tipo === 'abertura') return paredes.some((w) => w.id === e.parede);
    if (e.tipo === 'linha') return e.pontos.every(dentro);
    if (e.tipo === 'cota') return dentro(e.a) && dentro(e.b);
    if (e.tipo === 'norte' || e.tipo === 'imagem' || e.tipo === 'via') return false;
    return dentro(e);
  });
  return ids.map((e) => e.id);
}

export const distanciaEntre = distancia;
