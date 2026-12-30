// O que se ajeita sozinho depois de cada mudança: pontos fixos seguem a quina em que estão, vestígios amarrados vão
// para o lugar que as distâncias dizem e cotas seguem os dois.
import { lugarEscolhido, desvioDoPonto } from './amarracao.ts';
import { resolverCotas, resolverReferencia } from './ancoras.ts';
import { distancia, sub } from './geometria.ts';
import { desenhoEmEscala } from './medidas.ts';
import { centroDoMarcador, MARCADOR_MM } from './papel.ts';
import type { Croqui, Elemento, Vestigio } from './tipos.ts';

function trocarOnde(croqui: Croqui, mudar: (e: Elemento) => Elemento): Croqui {
  let mudou = false;
  const elementos = croqui.elementos.map((e) => {
    const novo = mudar(e);
    if (novo !== e) mudou = true;
    return novo;
  });
  return mudou ? { ...croqui, elementos } : croqui;
}

function noLugar(elementos: readonly Elemento[], v: Vestigio): Vestigio {
  const lugar = v.amarracao && lugarEscolhido(elementos, v.amarracao);
  if (!lugar) return v;
  const centro = sub(lugar, desvioDoPonto(v, v.amarracao!.ponto));
  return distancia(centro, v) < 1e-9 ? v : { ...v, ...centro };
}

/**
 * Num croqui sem escala o marcador fica onde o Perito pôs: a distância do local não cabe num desenho de tamanho
 * inventado.
 */
export function acompanhar(croqui: Croqui): Croqui {
  const comRefs = resolverCotas(trocarOnde(croqui, (e) => (e.tipo === 'referencia' ? resolverReferencia(croqui.elementos, e) : e)));
  if (!comRefs.elementos.some((e) => e.tipo === 'vestigio' && e.amarracao) || !desenhoEmEscala(comRefs)) return comRefs;
  return resolverCotas(trocarOnde(comRefs, (e) => (e.tipo === 'vestigio' ? noLugar(comRefs.elementos, e) : e)));
}

/** O vestígio foi sozinho para o lugar, e o número dele caiu em cima de outro: vai para o lado que estiver livre. */
export function afastarNumero(croqui: Croqui, id: string, mm: number): Croqui {
  const v = croqui.elementos.find((e) => e.id === id);
  if (v?.tipo !== 'vestigio') return croqui;
  const outros = croqui.elementos.flatMap((e) => ((e.tipo === 'vestigio' || e.tipo === 'referencia') && e.id !== id ? [centroDoMarcador(e, mm), ...(e.tipo === 'vestigio' ? [{ x: e.x, y: e.y }] : [])] : []));
  const folga = (marcadorMm: Vestigio['marcadorMm']) => Math.min(...outros.map((p) => distancia(p, centroDoMarcador({ ...v, marcadorMm }, mm)) / mm));
  const basta = 2 * MARCADOR_MM + 0.6;
  if (outros.length === 0 || folga(v.marcadorMm) >= basta) return croqui;
  const { dx, dy } = v.marcadorMm;
  const raio = Math.max(Math.hypot(dx, dy), 2 * MARCADOR_MM + 1.4);
  const inicio = dx || dy ? Math.atan2(dy, dx) : -Math.PI / 4;
  // Do lado mais parecido com o de antes até o oposto; se nenhum servir, um pouco mais longe.
  const lados = [1, 1.6].flatMap((k) =>
    [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((i) => {
      const a = inicio + (i * Math.PI) / 6;
      return { dx: Math.cos(a) * raio * k, dy: Math.sin(a) * raio * k };
    }),
  );
  const marcadorMm = lados.find((l) => folga(l) >= basta) ?? lados.reduce((m, l) => (folga(l) > folga(m) ? l : m));
  return trocarOnde(croqui, (e) => (e === v ? { ...v, marcadorMm } : e));
}

/** O lugar deste vestígio vem das distâncias digitadas? Então ele não é arrastado. */
export const presoPelaAmarracao = (croqui: Croqui, e: Elemento): boolean =>
  e.tipo === 'vestigio' && !!e.amarracao && desenhoEmEscala(croqui) && lugarEscolhido(croqui.elementos, e.amarracao) !== null;
