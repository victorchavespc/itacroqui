// Calibração de foto ou planta: dois pontos marcados na imagem e a distância real entre eles. A medida fica guardada
// como uma cota presa à imagem; se a imagem mudar de tamanho depois, a cota deixa de bater e o site avisa.
import { ancoraNaFoto, dentroDaFoto } from './ancoras.ts';
import { distancia, type Ponto, soma, sub, vezes } from './geometria.ts';
import { medidaDigitada, paredesLigadas } from './paredes.ts';
import { type Cota, type Croqui, doTipo, type Elemento, type Imagem, type Parede } from './tipos.ts';

/** A imagem em que as duas pontas da cota estão presas. */
export function fotoDaCota(elementos: readonly Elemento[], c: Cota): Imagem | undefined {
  const id = c.a.ancora?.id;
  return id !== undefined && id === c.b.ancora?.id ? doTipo(elementos, 'imagem').find((e) => e.id === id) : undefined;
}

/** Medidas digitadas sobre a imagem. A primeira é a que calibra; as outras servem para conferir. */
export const calibracoesDe = (elementos: readonly Elemento[], foto: Imagem): Cota[] =>
  doTipo(elementos, 'cota').filter((c) => c.medida.tipo !== 'calculada' && fotoDaCota(elementos, c)?.id === foto.id);

export const fotosSemCalibrar = (croqui: Croqui): Imagem[] =>
  doTipo(croqui.elementos, 'imagem').filter((e) => !e.perspectiva && calibracoesDe(croqui.elementos, e).length === 0);

/** A parede foi desenhada por cima de uma imagem que tem escala? */
export const tracadaNaFoto = (elementos: readonly Elemento[], w: Parede): boolean =>
  doTipo(elementos, 'imagem').some((f) => !f.perspectiva && dentroDaFoto(f, w.a) && dentroDaFoto(f, w.b) && calibracoesDe(elementos, f).length > 0);

/** Pontos próximos demais fazem um erro pequeno no toque virar um erro grande no resto da imagem. */
export const pontosProximos = (foto: Imagem, a: Ponto, b: Ponto): boolean => distancia(a, b) < Math.max(foto.largura, foto.altura) * 0.12;

/**
 * Muda o tamanho da imagem para que a cota passe a ter a medida digitada. O que já estava desenhado em cima dela
 * acompanha, para continuar no mesmo lugar da foto. O que tem tamanho real conhecido (símbolo, parede com medida
 * digitada, via com medida digitada) só muda de lugar.
 */
export function calibrar(croqui: Croqui, idDaCota: string, valor: number): Croqui {
  const cota = croqui.elementos.find((e): e is Cota => e.id === idDaCota && e.tipo === 'cota');
  const foto = cota && fotoDaCota(croqui.elementos, cota);
  const atual = cota ? distancia(cota.a, cota.b) : 0;
  if (!cota || !foto || atual < 1e-9 || !(valor > 0)) return croqui;
  const k = valor / atual;
  if (Math.abs(k - 1) < 1e-9) return croqui;
  const centro: Ponto = { x: foto.x, y: foto.y };
  const leva = (p: Ponto): Ponto => soma(centro, vezes(sub(p, centro), k));
  const paredes = doTipo(croqui.elementos, 'parede');
  // Paredes ligadas a uma medida digitada andam juntas, sem mudar de tamanho.
  const passos = new Map<string, Ponto>();
  for (const w of paredes) {
    if (passos.has(w.id)) continue;
    const casa = paredesLigadas(paredes, w.id);
    if (!casa.some((v) => medidaDigitada(v.medida))) continue;
    const meio = vezes(casa.flatMap((v) => [v.a, v.b]).reduce(soma), 1 / (2 * casa.length));
    for (const v of casa) passos.set(v.id, sub(leva(meio), meio));
  }
  const parede = (w: Parede): Parede => {
    const passo = passos.get(w.id);
    return passo ? { ...w, a: soma(w.a, passo), b: soma(w.b, passo) } : { ...w, a: leva(w.a), b: leva(w.b), espessura: w.espessura * k };
  };
  const elementos = croqui.elementos.map((e): Elemento => {
    switch (e.tipo) {
      case 'imagem':
        return e.id === foto.id ? { ...e, largura: e.largura * k, altura: e.altura * k } : { ...e, ...leva(e) };
      case 'parede':
        return parede(e);
      case 'abertura':
        return passos.has(e.parede) ? e : { ...e, posicao: e.posicao * k, largura: e.largura * k };
      case 'linha':
        return { ...e, pontos: e.pontos.map(leva) };
      case 'forma':
        return { ...e, ...leva(e), largura: e.largura * k, altura: e.altura * k };
      case 'cota':
        return { ...e, a: { ...e.a, ...leva(e.a) }, b: { ...e.b, ...leva(e.b) } };
      case 'via': {
        if (Object.values(e.medidas).some((m) => m.tipo !== 'calculada')) return { ...e, ...leva(e) };
        const tamanhos = { largura: e.largura * k, transversal: e.transversal * k, canteiro: e.canteiro * k, raio: e.raio * k, ilha: e.ilha * k, anel: e.anel * k, margem: e.margem * k, esquina: e.esquina * k };
        return { ...e, ...leva(e), ...tamanhos, bracos: e.bracos.map((b) => b * k) };
      }
      case 'simbolo':
      case 'vestigio':
      case 'texto':
      case 'norte':
      case 'referencia':
        return { ...e, ...leva(e) };
    }
  });
  return { ...croqui, elementos };
}

export const pontaNaFoto = (foto: Imagem, p: Ponto): Cota['a'] => ({ x: p.x, y: p.y, ancora: ancoraNaFoto(foto, p) });
