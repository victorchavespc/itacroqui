// Como cada elemento responde ao ser arrastado. Recebe o croqui do começo do gesto e quanto o dedo andou;
// devolve o croqui daquele instante. Nada aqui depende da tela.
import { acompanhar } from '../dominio/acompanhar.ts';
import { fotoDaCota, pontaNaFoto } from '../dominio/calibracao.ts';
import { achar, mover, trocar, trocarParedes } from '../dominio/croqui.ts';
import { encaixarAbertura, encaixarObjeto, encaixarParedes, encaixarPonto, type Guia, type OpcoesDoPonto, type PontoEncaixado } from '../dominio/encaixe.ts';
import { naGrade } from '../dominio/grade.ts';
import { direcao, distancia, escalar, esquerda, mesmoPonto, type Ponto, projetar, soma, sub, vezes } from '../dominio/geometria.ts';
import { type Ambiente, MARCADOR_MM } from '../dominio/papel.ts';
import { comprimento, moverCanto, prenderNaParede } from '../dominio/paredes.ts';
import { type Abertura, type Cota, type Croqui, doTipo, type Elemento, type Linha, type Parede, podeMexer, type Referencia, type SimboloNoCroqui, type Vestigio, type Via } from '../dominio/tipos.ts';
import { esticarBraco } from '../dominio/vias.ts';
import { vaoLivre } from './acoes.ts';
import { type Alca, giroPara, proporcional, redimensionar } from './alcas.ts';

export interface Passo {
  croqui: Croqui;
  guias: Guia[];
  /** Paredes com medida digitada que o gesto mudaria. O croqui volta igual. */
  impedidas: Parede[];
  /** Ponto encaixado, para mostrar na tela. */
  alvo?: PontoEncaixado;
}

export interface Condicoes {
  amb: Ambiente;
  /** Alcance do encaixe, em metros. Zero desliga. */
  tol: number;
  /** Lado do quadrado em que as coisas grudam, em metros. Null quando a grade está solta. */
  grade: number | null;
}

/** O que não grudou em nada do desenho gruda no quadriculado. */
export const encaixarNaGrade = (r: PontoEncaixado, grade: number | null): PontoEncaixado => (r.tipo === 'livre' && grade ? { ...r, ponto: naGrade(r.ponto, grade) } : r);

/** Ponto do elemento que vai para o cruzamento das linhas da grade. */
const baseDoElemento = (e: Elemento): Ponto | null => ('x' in e ? e : e.tipo === 'linha' ? e.pontos[0]! : e.tipo === 'parede' ? e.a : null);

const passo = (croqui: Croqui, guias: Guia[] = [], alvo?: PontoEncaixado): Passo => ({ croqui: acompanhar(croqui), guias, impedidas: [], ...(alvo ? { alvo } : {}) });

export function arrastarElementos(base: Croqui, ids: readonly string[], d: Ponto, { amb, tol, grade }: Condicoes): Passo {
  const alvos = ids.map((id) => achar(base, id)).filter((e): e is Elemento => !!e && podeMexer(base, e));
  if (alvos.length === 0) return passo(base);
  let falta: Ponto = { x: 0, y: 0 };
  let guias: Guia[] = [];
  if (alvos.length === 1) {
    const e = alvos[0]!;
    if (e.tipo === 'abertura') return passo(arrastarAbertura(base, e, d, tol));
    if (e.tipo === 'cota') return passo(arrastarCota(base, e, d, amb.mm));
    if (e.tipo === 'referencia') return arrastarReferencia(base, e, d, tol, grade);
    if (tol > 0 && (e.tipo === 'simbolo' || e.tipo === 'forma')) {
      const r = encaixarObjeto(base, { ...e, x: e.x + d.x, y: e.y + d.y }, tol, ids);
      falta = { x: r.dx, y: r.dy };
      guias = r.guias;
    }
    if (tol > 0 && e.tipo === 'vestigio') {
      const para = soma(e, d);
      falta = sub(encaixarPonto(base, para, tol * 0.5, { soParedes: true }).ponto, para);
    }
  } else if (tol > 0 && alvos.some((e) => e.tipo === 'parede')) {
    const r = encaixarParedes(base, ids, d, tol);
    falta = { x: r.dx, y: r.dy };
    guias = r.guias;
  }
  const partida = grade && !falta.x && !falta.y && guias.length === 0 ? baseDoElemento(alvos[0]!) : null;
  if (partida) falta = sub(naGrade(soma(partida, d), grade!), soma(partida, d));
  const r = mover(base, ids, soma(d, falta));
  return r.impedidas.length > 0 ? { croqui: base, guias: [], impedidas: r.impedidas } : passo(r.croqui, guias);
}

function arrastarAbertura(base: Croqui, o: Abertura, d: Ponto, tol: number): Croqui {
  const w = achar(base, o.parede);
  if (w?.tipo !== 'parede') return base;
  const u = direcao(w.a, w.b);
  const para = soma(soma(w.a, vezes(u, o.posicao)), d);
  const r = encaixarAbertura(base, para, o.largura, tol * 0.6);
  if (!r) return base;
  // Só troca de parede quando o dedo está de fato em cima da outra.
  const destino = r.parede !== o.parede && r.distancia > 0.35 ? w : (achar(base, r.parede) as Parede);
  const desejada = destino.id === r.parede ? r.posicao : prenderNaParede(w, o.posicao + escalar(d, u), o.largura);
  if (comprimento(destino) < o.largura) return base;
  const posicao = vaoLivre(base, destino, desejada, o.largura, o.id);
  return posicao === null ? base : trocar<Abertura>(base, o.id, (x) => ({ ...x, parede: destino.id, posicao }));
}

/** Vestígio e outro ponto fixo não servem de apoio para um ponto fixo. */
export const semLugarFixo = (croqui: Croqui): string[] =>
  croqui.elementos.filter((e) => e.tipo === 'vestigio' || e.tipo === 'referencia' || e.tipo === 'cota').map((e) => e.id);

/** O ponto fixo gruda na quina, no meio-fio ou no poste em que é solto, e passa a acompanhá-lo. */
function arrastarReferencia(base: Croqui, r: Referencia, d: Ponto, tol: number, grade: number | null): Passo {
  const alvo = encaixarNaGrade(encaixarOuSoltar(base, soma(r, d), tol, { ignorar: semLugarFixo(base) }), grade);
  const { ancora: _, ...solto } = r;
  return passo(trocar(base, r.id, () => ({ ...solto, ...alvo.ponto, ...(alvo.ancora ? { ancora: alvo.ancora } : {}) })), alvo.guias, alvo);
}

/** Arrastar a medida afasta a linha dos pontos medidos; os pontos não mudam. */
function arrastarCota(base: Croqui, c: Cota, d: Ponto, mm: number): Croqui {
  const n = esquerda(direcao(c.a, c.b));
  const livre = c.afastamentoMm + escalar(d, n) / mm;
  const afastamentoMm = Math.abs(livre) < 1.6 ? 0 : Math.round(livre * 2) / 2;
  return trocar<Cota>(base, c.id, (x) => ({ ...x, afastamentoMm }));
}

/** Ponto encaixado, ou o próprio ponto quando o encaixe está desligado. */
export const encaixarOuSoltar = (croqui: Croqui, p: Ponto, tol: number, op: OpcoesDoPonto): PontoEncaixado =>
  tol > 0 ? encaixarPonto(croqui, p, tol, op) : { ponto: p, tipo: 'livre', guias: [] };

export function arrastarAlca(base: Croqui, id: string, alca: Alca, para: Ponto, { amb, tol, grade }: Condicoes): Passo {
  const e = achar(base, id);
  if (!e) return passo(base);
  switch (alca.tipo) {
    case 'girar':
      if (!('giro' in e)) return passo(base);
      return passo(trocar(base, id, (x) => ({ ...x, giro: giroPara({ x: e.x, y: e.y }, para, tol > 0) }) as Elemento));
    case 'tamanho': {
      if (!('largura' in e && 'altura' in e && 'giro' in e)) return passo(base);
      const r = redimensionar(e, alca.canto, para, proporcional(e), 2 * amb.mm);
      return passo(trocar(base, id, (x) => ({ ...x, ...r }) as Elemento));
    }
    case 'numero': {
      if (e.tipo === 'simbolo' && e.etiqueta) {
        const [dx, dy] = [(para.x - e.x) / amb.mm, (para.y - e.y) / amb.mm];
        const noMeio = Math.hypot(dx, dy) < 2;
        return passo(trocar<SimboloNoCroqui>(base, id, (s) => ({ ...s, etiqueta: { ...s.etiqueta!, dx: noMeio ? 0 : dx, dy: noMeio ? 0 : dy } })));
      }
      if (e.tipo !== 'vestigio' && e.tipo !== 'referencia') return passo(base);
      const dx = (para.x - e.x) / amb.mm;
      const dy = (para.y - e.y) / amb.mm;
      const juntar = (e.tipo === 'referencia' || e.simbolo === null) && Math.hypot(dx, dy) < MARCADOR_MM * 1.2;
      return passo(trocar<Vestigio | Referencia>(base, id, (v) => ({ ...v, marcadorMm: juntar ? { dx: 0, dy: 0 } : { dx, dy } })));
    }
    case 'vertice': {
      if (e.tipo !== 'linha') return passo(base);
      const vizinho = e.pontos[alca.indice === 0 ? 1 : alca.indice - 1]!;
      const r = encaixarNaGrade(encaixarOuSoltar(base, para, tol, { origem: vizinho, angulos: !e.curva, ignorar: [id] }), grade);
      return passo(trocar<Linha>(base, id, (l) => ({ ...l, pontos: l.pontos.map((p, i) => (i === alca.indice ? r.ponto : p)) })), r.guias, r);
    }
    case 'braco':
      return e.tipo === 'via' ? passo(trocar<Via>(base, id, (v) => esticarBraco(v, alca.indice, para))) : passo(base);
    case 'borda':
      return e.tipo === 'abertura' ? passo(alargarAbertura(base, e, alca.lado, para)) : passo(base);
    case 'ponta': {
      if (e.tipo === 'cota') {
        const outra = alca.lado === 'a' ? e.b : e.a;
        const foto = fotoDaCota(base.elementos, e);
        if (foto) {
          // Ponto marcado na imagem: vai exatamente para onde o dedo está.
          const livre: PontoEncaixado = { ponto: para, tipo: 'livre', guias: [] };
          return passo(trocar<Cota>(base, id, (c) => ({ ...c, [alca.lado]: pontaNaFoto(foto, para) })), [], livre);
        }
        const r = encaixarOuSoltar(base, para, tol, { origem: outra, ...(outra.ancora ? { ancoraDaOrigem: outra.ancora } : {}), angulos: true, ignorar: [id] });
        const ponta = r.ancora ? { ...r.ponto, ancora: r.ancora } : { ...r.ponto };
        return passo(trocar<Cota>(base, id, (c) => ({ ...c, [alca.lado]: ponta })), r.guias, r);
      }
      if (e.tipo !== 'parede') return passo(base);
      const paredes = doTipo(base.elementos, 'parede');
      const juntas = paredes.filter((w) => mesmoPonto(w.a, e[alca.lado]) || mesmoPonto(w.b, e[alca.lado])).map((w) => w.id);
      const outra = alca.lado === 'a' ? e.b : e.a;
      const r = encaixarNaGrade(encaixarOuSoltar(base, para, tol, { origem: outra, angulos: true, ignorar: juntas }), grade);
      if (distancia(r.ponto, outra) < 0.05) return passo(base);
      const m = moverCanto(paredes, id, alca.lado, r.ponto);
      if (m.impedidas.length > 0) return { croqui: base, guias: [], impedidas: m.impedidas };
      return passo(trocarParedes(base, m.paredes), r.guias, r);
    }
  }
}

function alargarAbertura(base: Croqui, o: Abertura, lado: 'a' | 'b', para: Ponto): Croqui {
  const w = achar(base, o.parede);
  if (w?.tipo !== 'parede') return base;
  const total = comprimento(w);
  const outras = doTipo(base.elementos, 'abertura').filter((x) => x.parede === w.id && x.id !== o.id);
  const fixo = lado === 'a' ? o.posicao + o.largura / 2 : o.posicao - o.largura / 2;
  // Até a próxima porta ou janela, ou até a quina.
  const limite =
    lado === 'a'
      ? Math.max(0, ...outras.map((x) => x.posicao + x.largura / 2).filter((v) => v <= fixo - o.largura + 1e-6))
      : Math.min(total, ...outras.map((x) => x.posicao - x.largura / 2).filter((v) => v >= fixo + o.largura - 1e-6));
  const ao = projetar(para, w.a, w.b).t * total;
  const borda = lado === 'a' ? Math.min(Math.max(ao, limite), fixo - 0.3) : Math.max(Math.min(ao, limite), fixo + 0.3);
  // De 5 em 5 cm, para chegar fácil em medidas comuns.
  const largura = Math.max(0.3, Math.round(Math.abs(fixo - borda) * 20) / 20);
  if (Math.abs(limite - fixo) < largura - 1e-6) return base;
  return trocar<Abertura>(base, o.id, (x) => ({ ...x, largura, posicao: lado === 'a' ? fixo - largura / 2 : fixo + largura / 2 }));
}
