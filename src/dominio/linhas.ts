// Linhas que representam alguma coisa no local: muro, cerca, defensa, marca de pneu e sulco. E a curva que passa
// pelos pontos marcados.
import { direcao, distancia, esquerda, meio, type Ponto, soma, sub, vezes } from './geometria.ts';
import { LINHA_MM } from './papel.ts';
import type { Ancora, Croqui, EstiloDaLinha, Linha } from './tipos.ts';

export const NOME_DO_ESTILO: Record<EstiloDaLinha, string> = {
  traco: 'Traço simples',
  muro: 'Muro',
  cerca: 'Cerca',
  defensa: 'Defensa metálica',
  pneu: 'Marca de pneu',
  sulco: 'Sulco no piso',
};

/** Largura do que a linha representa, em metros. O traço simples só tem espessura de papel. */
export const LARGURA_DO_ESTILO: Record<EstiloDaLinha, number> = { traco: 0, muro: 0.15, cerca: 0.1, defensa: 0.32, pneu: 0.2, sulco: 0.12 };

/** Na folha nenhuma linha some por ser fina demais no local. */
export const MENOR_LARGURA_MM: Record<EstiloDaLinha, number> = { traco: 0, muro: 0.9, cerca: 1.6, defensa: 1.6, pneu: 1, sulco: 0.9 };

/** Largura com que a linha é desenhada, em metros. */
export const larguraDaLinha = (e: Pick<Linha, 'estilo' | 'espessura'>, mm: number): number =>
  e.estilo === 'traco' ? LINHA_MM[e.espessura] * mm : Math.max(LARGURA_DO_ESTILO[e.estilo], MENOR_LARGURA_MM[e.estilo] * mm);

/** Pedaços de cada trecho da curva: o bastante para não se verem as quinas. */
const PEDACOS = 14;

/** Curva suave que passa por todos os pontos (Catmull-Rom centrípeta, que não faz laço). */
export function curvaPelosPontos(pontos: readonly Ponto[]): Ponto[] {
  const p = pontos.filter((q, i) => i === 0 || distancia(q, pontos[i - 1]!) > 1e-9);
  if (p.length < 3) return [...p];
  // Pontas fictícias, do outro lado de cada extremo.
  const lista = [sub(vezes(p[0]!, 2), p[1]!), ...p, sub(vezes(p.at(-1)!, 2), p.at(-2)!)];
  const saida: Ponto[] = [p[0]!];
  for (let i = 1; i + 2 < lista.length; i++) {
    const [a, b, c, d] = [lista[i - 1]!, lista[i]!, lista[i + 1]!, lista[i + 2]!];
    const t1 = Math.sqrt(distancia(a, b));
    const t2 = t1 + Math.sqrt(distancia(b, c));
    const t3 = t2 + Math.sqrt(distancia(c, d));
    const entre = (m: Ponto, n: Ponto, ti: number, tf: number, t: number): Ponto => soma(vezes(m, (tf - t) / (tf - ti)), vezes(n, (t - ti) / (tf - ti)));
    for (let k = 1; k <= PEDACOS; k++) {
      if (k === PEDACOS) {
        saida.push(c);
        break;
      }
      const t = t1 + ((t2 - t1) * k) / PEDACOS;
      const [ab, bc, cd] = [entre(a, b, 0, t1, t), entre(b, c, t1, t2, t), entre(c, d, t2, t3, t)];
      saida.push(entre(entre(ab, bc, 0, t2, t), entre(bc, cd, t1, t3, t), t1, t2, t));
    }
  }
  return saida;
}

const curvas = new WeakMap<readonly Ponto[], Ponto[]>();

/** Por onde a linha passa, em metros. */
export function caminhoDaLinha(e: Pick<Linha, 'pontos' | 'curva' | 'livre'>): readonly Ponto[] {
  if (!e.curva || e.livre || e.pontos.length < 3) return e.pontos;
  let c = curvas.get(e.pontos);
  if (!c) curvas.set(e.pontos, (c = curvaPelosPontos(e.pontos)));
  return c;
}

/** Quanto a curva nova se afasta da reta, para se ver que é curva e onde puxar. */
const BARRIGA = 0.18;

/** Curva pede ao menos um ponto no meio do caminho. */
export function comCurva(e: Linha, curva: boolean): Linha {
  if (!curva || e.pontos.length > 2) return { ...e, curva };
  const [a, b] = [e.pontos[0]!, e.pontos[1]!];
  const alto = vezes(esquerda(direcao(a, b)), BARRIGA * distancia(a, b));
  return { ...e, curva, pontos: [a, soma(meio(a, b), alto), b] };
}

/** Mais um ponto no meio do trecho mais comprido, para dobrar a linha ali. */
export function comMaisUmPonto(e: Linha): Linha {
  const { pontos } = e;
  let maior = 0;
  for (let i = 1; i < pontos.length - 1; i++) if (distancia(pontos[i]!, pontos[i + 1]!) > distancia(pontos[maior]!, pontos[maior + 1]!)) maior = i;
  const caminho = caminhoDaLinha(e);
  const novo = e.curva && caminho.length > pontos.length ? caminho[maior * PEDACOS + PEDACOS / 2]! : meio(pontos[maior]!, pontos[maior + 1]!);
  return { ...e, pontos: [...pontos.slice(0, maior + 1), novo, ...pontos.slice(maior + 1)] };
}

export const comMenosUmPonto = (e: Linha): Linha => (e.pontos.length <= 2 ? e : { ...e, pontos: e.pontos.filter((_, i) => i !== e.pontos.length - 2) });

/** Pontos a cada `passo` metros, com a direção do caminho em cada um. Começa e termina nas pontas. */
export function aoLongo(caminho: readonly Ponto[], passo: number): { ponto: Ponto; direcao: Ponto }[] {
  const total = caminho.slice(1).reduce((t, p, i) => t + distancia(caminho[i]!, p), 0);
  if (total === 0) return [];
  const vezesQueCabe = Math.max(1, Math.round(total / passo));
  const certo = total / vezesQueCabe;
  const saida: { ponto: Ponto; direcao: Ponto }[] = [];
  let [i, andado] = [0, 0];
  for (let n = 0; n <= vezesQueCabe; n++) {
    const alvo = Math.min(total, n * certo);
    while (i < caminho.length - 2 && andado + distancia(caminho[i]!, caminho[i + 1]!) < alvo - 1e-9) andado += distancia(caminho[i]!, caminho[++i]!);
    const [a, b] = [caminho[i]!, caminho[i + 1]!];
    const d = distancia(a, b);
    const u = d > 0 ? direcao(a, b) : { x: 1, y: 0 };
    saida.push({ ponto: soma(a, vezes(u, Math.min(d, alvo - andado))), direcao: u });
  }
  return saida;
}

/** A mesma linha deslocada para um lado, acompanhando as dobras. */
export function paralela(caminho: readonly Ponto[], d: number): Ponto[] {
  return caminho.map((p, i) => {
    const antes = i > 0 ? direcao(caminho[i - 1]!, p) : null;
    const depois = i < caminho.length - 1 ? direcao(p, caminho[i + 1]!) : null;
    const [m, n] = [esquerda(antes ?? depois!), esquerda(depois ?? antes!)];
    const s = soma(m, n);
    const tamanho2 = s.x * s.x + s.y * s.y;
    // Na quina o deslocamento cresce, com limite para a ponta não disparar.
    return soma(p, vezes(s, tamanho2 < 0.5 ? d / Math.SQRT2 : (2 * d) / tamanho2));
  });
}

/** Troca a linha e leva junto as medidas e os pontos fixos presos aos pontos dela, que mudaram de ordem. */
export function trocarLinha(croqui: Croqui, id: string, mudar: (e: Linha) => Linha): Croqui {
  const antes = croqui.elementos.find((e): e is Linha => e.id === id && e.tipo === 'linha');
  if (!antes) return croqui;
  const depois = mudar(antes);
  const presa = <T extends { ancora?: Ancora | undefined }>(p: T): T => {
    if (p.ancora?.id !== id) return p;
    const i = depois.pontos.indexOf(antes.pontos[Number(p.ancora.ponto.slice(1))]!);
    if (i >= 0) return { ...p, ancora: { id, ponto: `p${i}` } };
    const { ancora: _, ...solta } = p;
    return solta as T;
  };
  return {
    ...croqui,
    elementos: croqui.elementos.map((e) => (e.id === id ? depois : e.tipo === 'cota' ? { ...e, a: presa(e.a), b: presa(e.b) } : e.tipo === 'referencia' ? presa(e) : e)),
  };
}
