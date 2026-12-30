// Alças do elemento selecionado: girar, redimensionar, mover pontas e o número do vestígio.
import { acharSimbolo } from '../biblioteca/biblioteca.ts';
import { cantosDoObjeto } from '../dominio/caixas.ts';
import { cantosGirados, distancia, girar, grausDe, normalizarGraus, type Ponto, soma, sub, vezes } from '../dominio/geometria.ts';
import { type Ambiente, centroDaEtiqueta, centroDoMarcador, MARCADOR_MM, medidasDoTexto, NORTE_MM, tamanhoDesenhado } from '../dominio/papel.ts';
import { paraFora, pontoNaParede } from '../dominio/paredes.ts';
import { type Croqui, type Elemento, type Parede, podeMexer } from '../dominio/tipos.ts';
import { larguraDaPista, pontasDosBracos, raioDeFora } from '../dominio/vias.ts';

export type Alca =
  | { tipo: 'girar'; ponto: Ponto; base: Ponto }
  | { tipo: 'tamanho'; ponto: Ponto; canto: 0 | 1 | 2 | 3 }
  | { tipo: 'ponta'; ponto: Ponto; lado: 'a' | 'b' }
  | { tipo: 'vertice'; ponto: Ponto; indice: number }
  | { tipo: 'borda'; ponto: Ponto; lado: 'a' | 'b' }
  | { tipo: 'numero'; ponto: Ponto }
  /** Ponta de um braço da via: estica ou encurta o desenho. */
  | { tipo: 'braco'; ponto: Ponto; indice: number };

/** Distância da alça de girar até o objeto, em pixels. */
const BRACO_PX = 34;

/** `px` são os pixels por metro. Com o dedo, objeto pequeno não ganha alça de tamanho: ela cobriria o objeto. */
export function alcasDe(croqui: Croqui, e: Elemento, amb: Ambiente, px: number, dedo: boolean): Alca[] {
  if (!podeMexer(croqui, e)) return [];
  const alcaDeGirar = (centro: Ponto, meiaAltura: number, giro: number): Alca => {
    const cima = girar({ x: 0, y: -1 }, giro);
    return { tipo: 'girar', base: soma(centro, vezes(cima, meiaAltura)), ponto: soma(centro, vezes(cima, meiaAltura + BRACO_PX / px)) };
  };
  switch (e.tipo) {
    case 'parede':
      return [{ tipo: 'ponta', lado: 'a', ponto: e.a }, { tipo: 'ponta', lado: 'b', ponto: e.b }];
    case 'cota':
      return [{ tipo: 'ponta', lado: 'a', ponto: e.a }, { tipo: 'ponta', lado: 'b', ponto: e.b }];
    case 'linha':
      if (e.livre) return [];
      return e.pontos.map((ponto, indice) => ({ tipo: 'vertice', ponto, indice }));
    case 'abertura': {
      const w = croqui.elementos.find((x): x is Parede => x.id === e.parede && x.tipo === 'parede');
      if (!w || e.largura * px < (dedo ? 90 : 36)) return [];
      const eixo = vezes(paraFora(w), w.espessura / 2);
      return [
        { tipo: 'borda', lado: 'a', ponto: soma(pontoNaParede(w, e.posicao - e.largura / 2), eixo) },
        { tipo: 'borda', lado: 'b', ponto: soma(pontoNaParede(w, e.posicao + e.largura / 2), eixo) },
      ];
    }
    case 'via':
      return [
        ...pontasDosBracos(e).map(({ indice, ponto }): Alca => ({ tipo: 'braco', indice, ponto })),
        alcaDeGirar(e, e.forma === 'rotatoria' ? raioDeFora(e) : larguraDaPista(e) / 2, e.giro),
      ];
    case 'referencia':
      return [{ tipo: 'numero', ponto: centroDoMarcador(e, amb.mm) }];
    case 'texto':
      return [alcaDeGirar(e, medidasDoTexto(e, amb).altura / 2, e.giro)];
    case 'norte': {
      const cima = girar({ x: 0, y: -1 }, e.giro);
      return [{ tipo: 'girar', base: e, ponto: soma(e, vezes(cima, NORTE_MM.topo * amb.mm + 18 / px)) }];
    }
    case 'simbolo':
    case 'vestigio':
    case 'forma':
    case 'imagem': {
      const simbolo = 'simbolo' in e ? e.simbolo : undefined;
      if (e.tipo === 'vestigio' && simbolo === null) {
        // Só o número: o ponto do vestígio e o número podem ficar separados por uma linha.
        return distancia(e, centroDoMarcador(e, amb.mm)) > MARCADOR_MM * amb.mm ? [{ tipo: 'numero', ponto: centroDoMarcador(e, amb.mm) }] : [];
      }
      const t = simbolo ? tamanhoDesenhado({ simbolo, largura: e.largura, altura: e.altura }, amb) : { ...e, ampliado: false };
      const cantos = cantosDoObjeto(simbolo ? { ...e, simbolo } : { ...e, simbolo: null }, amb);
      const alcas: Alca[] = [alcaDeGirar(e, t.altura / 2, e.giro)];
      // Símbolo ampliado além do tamanho real não é redimensionado com a mão: o tamanho dele é digitado.
      const menor = Math.min(t.largura, t.altura) * px;
      if (!t.ampliado && menor >= (dedo ? 34 : 14)) {
        for (const canto of menor > 60 ? ([0, 1, 2, 3] as const) : ([2] as const)) alcas.push({ tipo: 'tamanho', canto, ponto: cantos[canto]! });
      }
      if (e.tipo === 'vestigio') alcas.push({ tipo: 'numero', ponto: centroDoMarcador(e, amb.mm) });
      // No meio do objeto, puxar a etiqueta seria puxar o objeto: ela só tem alça quando está ao lado.
      if (e.tipo === 'simbolo' && e.etiqueta && (e.etiqueta.dx || e.etiqueta.dy)) alcas.push({ tipo: 'numero', ponto: centroDaEtiqueta(e, e.etiqueta, amb.mm) });
      return alcas;
    }
  }
}

/** Largura e altura mudam juntas neste elemento? */
export function proporcional(e: Elemento): boolean {
  if (e.tipo === 'imagem') return true;
  return 'simbolo' in e && e.simbolo !== null && e.tipo !== 'abertura' ? (acharSimbolo(e.simbolo)?.proporcional ?? false) : false;
}

/** Novo tamanho ao arrastar um canto; o canto oposto fica parado. */
export function redimensionar(
  e: { x: number; y: number; largura: number; altura: number; giro: number },
  canto: 0 | 1 | 2 | 3,
  para: Ponto,
  juntas: boolean,
  minimo: number,
): { x: number; y: number; largura: number; altura: number } {
  const oposto = cantosGirados(e, e.largura, e.altura, e.giro)[((canto + 2) % 4) as 0 | 1 | 2 | 3];
  const diagonal = girar(sub(para, oposto), -e.giro);
  const [sx, sy] = [canto === 1 || canto === 2 ? 1 : -1, canto >= 2 ? 1 : -1];
  let largura = Math.max(minimo, diagonal.x * sx);
  let altura = Math.max(minimo, diagonal.y * sy);
  if (juntas) {
    const f = Math.max(largura / e.largura, altura / e.altura, minimo / Math.min(e.largura, e.altura));
    largura = e.largura * f;
    altura = e.altura * f;
  }
  const centro = soma(oposto, girar({ x: (largura / 2) * sx, y: (altura / 2) * sy }, e.giro));
  return { ...centro, largura, altura };
}

/** Giro que aponta o alto do objeto para o ponto, grudando de 45 em 45 graus. */
export function giroPara(centro: Ponto, ponto: Ponto, grudar: boolean): number {
  const g = normalizarGraus(grausDe(sub(ponto, centro)) + 90);
  const redondo = normalizarGraus(Math.round(g / 45) * 45);
  const falta = Math.abs(((g - redondo + 540) % 360) - 180);
  if (grudar && falta < 5) return redondo;
  return normalizarGraus(Math.round(g));
}
