// Desenha as vias por baixo de tudo. Todas são feitas juntas, em camadas: assim duas vias que se tocam viram uma só.
import { direcao, type Ponto, soma, sub, vezes } from '../dominio/geometria.ts';
import { TRACO_FINO_MM, TRACO_MM } from '../dominio/papel.ts';
import type { Via } from '../dominio/tipos.ts';
import { desenhoDaVia } from '../dominio/vias.ts';
import { ACOSTAMENTO, ASFALTO, TINTA } from './cores.ts';
import type { Pincel } from './pincel.ts';

/** Traço e vão da faixa tracejada, em metros de pista. Na folha, nunca menores que o legível. */
const TRACEJADA_M = [2, 2];
const MENOR_TRACO_MM = 1.4;

export function desenharVias(pincel: Pincel, vias: readonly Via[]): void {
  const { ctx } = pincel;
  const desenhos = vias.map(desenhoDaVia);
  const linhas = (lista: readonly Ponto[][], espessura: number) => {
    ctx.beginPath();
    for (const l of lista) pincel.caminho(l);
    // Metade da linha some debaixo do preenchimento: ponta redonda sobraria do lado de fora.
    pincel.contornar(espessura, TINTA, [], 'butt');
  };
  const cheios = (lista: readonly Ponto[][], cor: string) => {
    for (const p of lista) {
      ctx.beginPath();
      pincel.caminho(p, true);
      pincel.preencher(cor);
    }
  };
  // O preenchimento de uma via cobre a borda da outra: onde elas se encontram, não sobra linha atravessada.
  desenhos.forEach((d) => linhas(d.limites, TRACO_FINO_MM * 2));
  // O acostamento é pavimentado, e a calçada não: um tom mais claro que a pista os distingue.
  desenhos.forEach((d, i) => cheios([d.contorno], vias[i]!.beira === 'acostamento' ? ACOSTAMENTO : '#fff'));
  desenhos.forEach((d) => linhas(d.bordas, TRACO_MM * 2));
  cheios(desenhos.map((d) => d.pista), ASFALTO);
  for (const d of desenhos) {
    cheios(d.ilhas, '#fff');
    linhas(d.ilhas.map((i) => [...i, i[0]!]), TRACO_MM);
    for (const f of d.faixas) {
      ctx.beginPath();
      pincel.caminho(f.pontos);
      const traco = TRACEJADA_M.map((m) => Math.max(MENOR_TRACO_MM, m / pincel.amb.mm));
      pincel.contornar(f.estilo === 'divisoria' ? TRACO_MM * 0.9 : TRACO_FINO_MM * 1.25, TINTA, f.tracejada ? traco : []);
    }
  }
}

/** Ponta de seta em q, vinda de p. */
export function pontaDeSeta(pincel: Pincel, p: Ponto, q: Ponto, tamanhoMm: number): void {
  const { ctx, amb } = pincel;
  const u = direcao(p, q);
  const base = sub(q, vezes(u, tamanhoMm * amb.mm));
  const lado = vezes({ x: -u.y, y: u.x }, tamanhoMm * 0.34 * amb.mm);
  ctx.beginPath();
  pincel.caminho([q, soma(base, lado), sub(base, lado)], true);
  pincel.preencher(TINTA);
}
