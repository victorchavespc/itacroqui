// Descobre o que está embaixo do dedo ou do mouse. O dedo é grosso: o que é pequeno ganha uma folga e tem
// preferência sobre o que é grande.
import { cantosDoObjeto } from '../dominio/caixas.ts';
import { cantosDaCaixa, cantosGirados, dentroDoPoligono, distancia, distanciaAoSegmento, type Ponto, projetar, soma, sub, vezes } from '../dominio/geometria.ts';
import { caminhoDaLinha, larguraDaLinha } from '../dominio/linhas.ts';
import { type Ambiente, caixaDaEtiqueta, caixaDaLetra, centroDoMarcador, desenhoDaCota, desenhoDaCotaDaParede, MARCADOR_MM, medidasDoTexto, NORTE_MM } from '../dominio/papel.ts';
import { corpoDaParede, paraFora, pontoNaParede } from '../dominio/paredes.ts';
import { medidasMostradas } from '../dominio/caixas.ts';
import { desenhoDaVia } from '../dominio/vias.ts';
import { type Abertura, CAMADA_DO_TIPO, CAMADAS, type Croqui, doTipo, type Elemento, type Parede, type Via } from '../dominio/tipos.ts';

function ateOPoligono(p: Ponto, cantos: readonly Ponto[]): number {
  if (dentroDoPoligono(p, [...cantos])) return 0;
  return Math.min(...cantos.map((c, i) => distanciaAoSegmento(p, c, cantos[(i + 1) % cantos.length]!)));
}

function ateALinha(p: Ponto, pontos: readonly Ponto[]): number {
  let menor = Infinity;
  for (let i = 1; i < pontos.length; i++) menor = Math.min(menor, distanciaAoSegmento(p, pontos[i - 1]!, pontos[i]!));
  return menor;
}

const acharParede = (croqui: Croqui, o: Abertura): Parede | undefined => croqui.elementos.find((e): e is Parede => e.id === o.parede && e.tipo === 'parede');

/** Distância até o elemento, em metros. Zero quando o toque cai nele. */
export function ateOElemento(croqui: Croqui, e: Elemento, p: Ponto, amb: Ambiente): number {
  const { mm } = amb;
  switch (e.tipo) {
    case 'parede':
      return ateOPoligono(p, corpoDaParede(e));
    case 'abertura': {
      const w = acharParede(croqui, e);
      if (!w) return Infinity;
      const fora = vezes(paraFora(w), w.espessura);
      const [a, b] = [pontoNaParede(w, e.posicao - e.largura / 2), pontoNaParede(w, e.posicao + e.largura / 2)];
      return ateOPoligono(p, [a, b, soma(b, fora), soma(a, fora)]);
    }
    case 'simbolo': {
      const c = caixaDaEtiqueta(e, amb);
      return Math.min(ateOPoligono(p, cantosDoObjeto(e, amb)), c ? ateOPoligono(p, cantosDaCaixa(c)) : Infinity);
    }
    case 'vestigio': {
      const doNumero = Math.max(0, distancia(p, centroDoMarcador(e, mm)) - MARCADOR_MM * mm);
      return e.simbolo === null ? Math.min(doNumero, distancia(p, e)) : Math.min(doNumero, ateOPoligono(p, cantosDoObjeto(e, amb)));
    }
    case 'cota': {
      const d = desenhoDaCota(e, mm);
      return Math.min(ateALinha(p, [d.p, d.q]), Math.max(0, distancia(p, d.texto) - 3 * mm));
    }
    case 'linha':
      return Math.max(0, ateALinha(p, caminhoDaLinha(e)) - (e.estilo === 'traco' ? 0 : larguraDaLinha(e, mm) / 2));
    case 'forma': {
      const cantos = cantosGirados(e, e.largura, e.altura, e.giro);
      // Forma sem fundo é só o contorno: o que está dentro continua podendo ser tocado.
      const contorno = ateALinha(p, [...cantos, cantos[0]]);
      return e.fundo === 'nenhum' ? contorno : ateOPoligono(p, cantos);
    }
    case 'texto': {
      const t = medidasDoTexto(e, amb);
      return ateOPoligono(p, cantosGirados(e, t.largura, t.altura, e.giro));
    }
    case 'norte':
      return Math.max(0, distancia(p, e) - NORTE_MM.topo * 0.7 * mm);
    case 'referencia': {
      const c = caixaDaLetra(e, mm);
      return Math.min(distancia(p, e), ateOPoligono(p, cantosGirados({ x: c.x + c.largura / 2, y: c.y + c.altura / 2 }, c.largura, c.altura, 0)));
    }
    case 'via':
      return ateOPoligono(p, desenhoDaVia(e).contorno);
    case 'imagem':
      return ateOPoligono(p, cantosGirados(e, e.largura, e.altura, e.giro));
  }
}

/** Fundo do desenho: só é escolhido quando não há mais nada no lugar tocado. */
const deFundo = (e: Elemento): boolean => e.tipo === 'imagem' || e.tipo === 'via';

const FINOS = new Set(['cota', 'linha', 'forma', 'texto', 'norte']);

/** Elemento tocado, ou null. `tol` é a folga em metros. */
export function elementoEm(croqui: Croqui, p: Ponto, tol: number, amb: Ambiente): Elemento | null {
  const visiveis = CAMADAS.filter((c) => croqui.camadas[c].visivel && !croqui.camadas[c].travada).flatMap((c) =>
    croqui.elementos.filter((e) => CAMADA_DO_TIPO[e.tipo] === c),
  );
  const deCima = [...visiveis].reverse().map((e) => ({ e, d: ateOElemento(croqui, e, p, amb) }));
  const maisPerto = (lista: typeof deCima, limite: number) =>
    lista.reduce<(typeof deCima)[number] | null>((m, x) => (x.d <= limite && (!m || x.d < m.d - 1e-9) ? x : m), null)?.e ?? null;

  // O número do vestígio e a letra do ponto fixo estão sempre por cima de tudo.
  const numeros = deCima.flatMap(({ e, d }): typeof deCima => {
    if (e.tipo === 'referencia') return [{ e, d }];
    return e.tipo === 'vestigio' ? [{ e, d: Math.max(0, distancia(p, centroDoMarcador(e, amb.mm)) - MARCADOR_MM * amb.mm) }] : [];
  });
  const noNumero = maisPerto(numeros, tol * 0.35);
  if (noNumero) return noNumero;

  const pequeno = (e: Elemento) => 'largura' in e && 'altura' in e && Math.max(e.largura, e.altura) < tol * 2.2;
  const pequenos = maisPerto(deCima.filter(({ e }) => pequeno(e) && !deFundo(e)), tol * 0.8);
  if (pequenos) return pequenos;
  const finos = maisPerto(deCima.filter(({ e }) => FINOS.has(e.tipo)), tol * 0.6);
  if (finos) return finos;
  const vao = maisPerto(deCima.filter(({ e }) => e.tipo === 'abertura'), tol * 0.4);
  if (vao) return vao;
  const exato = deCima.find(({ d, e }) => d <= 1e-9 && !deFundo(e));
  if (exato) return exato.e;
  const perto = maisPerto(deCima.filter(({ e }) => !deFundo(e)), tol);
  if (perto) return perto;
  const noFundo = (tipo: 'via' | 'imagem') => deCima.find(({ d, e }) => d <= 1e-9 && e.tipo === tipo)?.e;
  return paredeDaCota(croqui, p, tol, amb) ?? portaAberta(croqui, p) ?? noFundo('via') ?? viaDaCota(croqui, p, tol, amb) ?? noFundo('imagem') ?? null;
}

/** Tocar na medida mostrada ao lado da parede seleciona a parede. */
function paredeDaCota(croqui: Croqui, p: Ponto, tol: number, amb: Ambiente): Parede | null {
  if (!croqui.camadas.medidas.visivel || croqui.camadas.paredes.travada) return null;
  for (const w of doTipo(croqui.elementos, 'parede')) {
    if (!w.mostrarMedida) continue;
    const d = desenhoDaCotaDaParede(w, amb.mm);
    if (distancia(p, d.texto) < 5 * amb.mm || ateALinha(p, [d.p, d.q]) < tol * 0.6) return w;
  }
  return null;
}

/** O mesmo para a medida que fica na ponta da via, fora dela. */
function viaDaCota(croqui: Croqui, p: Ponto, tol: number, amb: Ambiente): Via | null {
  if (croqui.camadas.base.travada || !croqui.camadas.base.visivel) return null;
  const perto = (v: Via) => medidasMostradas(croqui, v, amb.mm).some(({ d }) => distancia(p, d.texto) < 5 * amb.mm || ateALinha(p, [d.p, d.q]) < tol * 0.6);
  return doTipo(croqui.elementos, 'via').find(perto) ?? null;
}

/** Tocar na área que a porta varre seleciona a porta, se não houver outra coisa ali. */
function portaAberta(croqui: Croqui, p: Ponto): Abertura | null {
  if (croqui.camadas.paredes.travada) return null;
  for (const o of doTipo(croqui.elementos, 'abertura')) {
    const w = acharParede(croqui, o);
    if (!w || !o.simbolo.startsWith('porta') || o.simbolo === 'porta-de-correr') continue;
    const ao = projetar(p, w.a, w.b).t * distancia(w.a, w.b);
    const rel = sub(p, w.a);
    const dentro = -(rel.x * paraFora(w).x + rel.y * paraFora(w).y);
    const fundo = o.paraFora ? -dentro - w.espessura : dentro;
    if (Math.abs(ao - o.posicao) <= o.largura / 2 && fundo > 0 && fundo <= o.largura) return o;
  }
  return null;
}

/** Elementos inteiros dentro do retângulo desenhado com o mouse. */
export function elementosNoLaco(croqui: Croqui, a: Ponto, b: Ponto, contorno: (e: Elemento) => Ponto[]): string[] {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return croqui.elementos
    .filter((e) => {
      const camada = croqui.camadas[CAMADA_DO_TIPO[e.tipo]];
      if (!camada.visivel || camada.travada) return false;
      const pontos = contorno(e);
      return pontos.length > 0 && pontos.every((p) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2);
    })
    .map((e) => e.id);
}
