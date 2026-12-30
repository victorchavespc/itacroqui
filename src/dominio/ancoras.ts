// Pontos notáveis dos elementos e âncoras: a cota presa ao canto da parede ou ao centro do vestígio
// acompanha quando eles se movem.
import { cantosGirados, distancia, escalar, girar, meio, type Ponto, projetar, soma, sub, vezes } from './geometria.ts';
import { corpoDaParede, paraFora, pontoNaParede, sentido } from './paredes.ts';
import { type Ancora, type Cota, type Croqui, ehObjeto, type Elemento, type Imagem, type Parede, type Referencia, type Via } from './tipos.ts';
import { desenhoDaVia, maisPertoNaLinha, pontoNaLinha } from './vias.ts';

export interface PontoNotavel extends Ponto {
  chave: string;
}

const acharParede = (elementos: readonly Elemento[], id: string): Parede | undefined =>
  elementos.find((e): e is Parede => e.id === id && e.tipo === 'parede');

/** Cantos, meios e centro que servem para encaixar e medir. */
export function pontosNotaveis(elementos: readonly Elemento[], e: Elemento): PontoNotavel[] {
  if (e.tipo === 'parede') {
    const [a, b, be, ae] = corpoDaParede(e);
    return [{ ...a, chave: 'a' }, { ...b, chave: 'b' }, { ...ae, chave: 'ae' }, { ...be, chave: 'be' }];
  }
  if (e.tipo === 'abertura') {
    const w = acharParede(elementos, e.parede);
    if (!w) return [];
    return [
      { ...pontoNaParede(w, e.posicao - e.largura / 2), chave: 'a' },
      { ...pontoNaParede(w, e.posicao + e.largura / 2), chave: 'b' },
    ];
  }
  if (e.tipo === 'linha') {
    return e.livre ? [] : e.pontos.map((p, i) => ({ ...p, chave: `p${i}` }));
  }
  if (e.tipo === 'via') return desenhoDaVia(e).nos.map(({ chave, ponto }) => ({ ...ponto, chave }));
  if (e.tipo === 'referencia') return [{ x: e.x, y: e.y, chave: 'c' }];
  if (ehObjeto(e) && e.tipo !== 'imagem') {
    const [no, ne, se, so] = cantosGirados(e, e.largura, e.altura, e.giro);
    const centro: PontoNotavel = { x: e.x, y: e.y, chave: 'c' };
    // Num vestígio, o que se mede é o ponto dele, não os cantos do desenho. As exceções são o veículo e a marca comprida.
    if (e.tipo === 'vestigio' && e.medir === 'centro') return [centro];
    if (e.tipo === 'vestigio' && e.medir === 'pontas') return [centro, { ...meio(no, ne), chave: 'n' }, { ...meio(se, so), chave: 's' }];
    const pontos: PontoNotavel[] = [
      { ...no, chave: 'no' },
      { ...ne, chave: 'ne' },
      { ...se, chave: 'se' },
      { ...so, chave: 'so' },
      { ...meio(no, ne), chave: 'n' },
      { ...meio(ne, se), chave: 'l' },
      { ...meio(se, so), chave: 's' },
      { ...meio(so, no), chave: 'o' },
    ];
    return e.tipo === 'forma' && e.forma === 'elipse' ? [centro, ...pontos.slice(4)] : [centro, ...pontos];
  }
  return [];
}

/** Face da parede que está do lado do ponto: a interna ou a externa. Devolve a distância dela à linha a–b. */
export const recuoDaFace = (w: Parede, p: Ponto): number =>
  escalar(sub(p, w.a), paraFora(w)) > w.espessura / 2 ? w.espessura : 0;

/** Pé da perpendicular de p na face da parede que está do lado dele, sem passar das pontas. */
export function peNaParede(w: Parede, p: Ponto): Ponto {
  const recuo = vezes(paraFora(w), recuoDaFace(w, p));
  const a = soma(w.a, recuo);
  const b = soma(w.b, recuo);
  const t = Math.min(1, Math.max(0, projetar(p, a, b).t));
  return soma(a, vezes(sub(b, a), t));
}

/** Meio-fio mais perto do ponto. */
export function peNoMeioFio(v: Via, p: Ponto): { ponto: Ponto; borda: number; t: number; distancia: number } {
  const achados = desenhoDaVia(v).bordas.map((linha, borda) => ({ ...maisPertoNaLinha(linha, p), borda }));
  return achados.reduce((m, x) => (x.distancia < m.distancia ? x : m));
}

export const ancoraNoMeioFio = (v: Via, borda: number, t: number): Ancora => ({ id: v.id, ponto: `m${borda}:${Number(t.toFixed(6))}` });

const naFoto = /^f(-?[\d.]+):(-?[\d.]+)$/;

/** Prende um ponto à foto, como fração da largura e da altura: ele acompanha quando ela é movida ou calibrada. */
export function ancoraNaFoto(e: Imagem, p: Ponto): Ancora {
  const d = girar(sub(p, e), -e.giro);
  return { id: e.id, ponto: `f${(d.x / e.largura + 0.5).toFixed(6)}:${(d.y / e.altura + 0.5).toFixed(6)}` };
}

export function dentroDaFoto(e: Imagem, p: Ponto): boolean {
  const d = girar(sub(p, e), -e.giro);
  return Math.abs(d.x) <= e.largura / 2 && Math.abs(d.y) <= e.altura / 2;
}

/** Onde está agora o ponto indicado pela âncora. `outra` é a outra ponta da cota, usada pelo pé da perpendicular. */
export function resolverAncora(elementos: readonly Elemento[], ancora: Ancora, outra: Ponto): Ponto | null {
  const e = elementos.find((x) => x.id === ancora.id);
  if (!e) return null;
  if (e.tipo === 'parede') {
    if (ancora.ponto === 'pe') return peNaParede(e, outra);
    const naFace = /^t(-?[\d.]+):([ie])$/.exec(ancora.ponto);
    if (naFace) {
      const p = soma(e.a, vezes(sub(e.b, e.a), Number(naFace[1])));
      return naFace[2] === 'e' ? soma(p, vezes(paraFora(e), e.espessura)) : p;
    }
  }
  if (e.tipo === 'via') {
    const [, tipo, borda, t] = /^(pe|m)(\d+)(?::([\d.]+))?$/.exec(ancora.ponto) ?? [];
    const linha = borda === undefined ? undefined : desenhoDaVia(e).bordas[Number(borda)];
    if (linha) return tipo === 'pe' ? maisPertoNaLinha(linha, outra).ponto : pontoNaLinha(linha, Number(t));
  }
  if (e.tipo === 'imagem') {
    const f = naFoto.exec(ancora.ponto);
    return f ? soma(e, girar({ x: (Number(f[1]) - 0.5) * e.largura, y: (Number(f[2]) - 0.5) * e.altura }, e.giro)) : null;
  }
  const p = pontosNotaveis(elementos, e).find((n) => n.chave === ancora.ponto);
  return p ? { x: p.x, y: p.y } : null;
}

/** Âncora para um ponto qualquer da face de uma parede, guardado como fração do comprimento. */
export function ancoraNaFace(w: Parede, p: Ponto): Ancora {
  const { t } = projetar(p, w.a, w.b);
  return { id: w.id, ponto: `t${Number(t.toFixed(6))}:${recuoDaFace(w, p) > 0 ? 'e' : 'i'}` };
}

export function resolverCota(elementos: readonly Elemento[], c: Cota): Cota {
  if (!c.a.ancora && !c.b.ancora) return c;
  let a: Ponto = c.a;
  let b: Ponto = c.b;
  // O pé da perpendicular depende da outra ponta; por isso é resolvido por último.
  const ordem = c.a.ancora?.ponto.startsWith('pe') ? (['b', 'a'] as const) : (['a', 'b'] as const);
  for (const lado of ordem) {
    const ancora = c[lado].ancora;
    if (!ancora) continue;
    const novo = resolverAncora(elementos, ancora, lado === 'a' ? b : a);
    if (!novo) continue;
    if (lado === 'a') a = novo;
    else b = novo;
  }
  if (distancia(a, c.a) < 1e-9 && distancia(b, c.b) < 1e-9) return c;
  return { ...c, a: { ...c.a, ...a }, b: { ...c.b, ...b } };
}

/** Atualiza as cotas presas a elementos que se moveram. */
export function resolverCotas(croqui: Croqui): Croqui {
  let mudou = false;
  const elementos = croqui.elementos.map((e) => {
    if (e.tipo !== 'cota') return e;
    const nova = resolverCota(croqui.elementos, e);
    if (nova !== e) mudou = true;
    return nova;
  });
  return mudou ? { ...croqui, elementos } : croqui;
}

/** O ponto fixo preso a uma quina ou ao meio-fio acompanha quando eles se movem. */
export function resolverReferencia(elementos: readonly Elemento[], r: Referencia): Referencia {
  if (!r.ancora) return r;
  const p = resolverAncora(elementos, r.ancora, r);
  return !p || distancia(p, r) < 1e-9 ? r : { ...r, ...p };
}

/** Direção da parede, para quem encosta objetos nela. */
export const eixoDaParede = sentido;
