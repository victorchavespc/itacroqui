// Cômodos prontos. As proporções vêm do manifest.json; as medidas, do Perito.
import { z } from 'zod';
import { novoId } from './croqui.ts';
import type { Ponto } from './geometria.ts';
import { pontoNaParede, prenderNaParede } from './paredes.ts';
import type { Elemento, Medida, Parede } from './tipos.ts';

const LADOS = ['norte', 'leste', 'sul', 'oeste'] as const;
const fracao = z.number().min(0).max(1);
/** Fração da largura e do comprimento, mais um ajuste em metros (para descontar a espessura da divisória). */
const lugar = z.tuple([fracao, fracao]).rest(z.number());

export const esquemaBase = z.object({
  id: z.string(),
  nome: z.string(),
  /** Completa o título: "Croqui 01: Planta baixa do quarto". */
  titulo: z.string(),
  largura: z.number().positive(),
  comprimento: z.number().positive(),
  /** Categoria de símbolos que abre primeiro. */
  categoria: z.string().optional(),
  divisorias: z.array(z.object({ de: lugar, ate: lugar })).default([]),
  aberturas: z
    .array(
      z.object({
        simbolo: z.string(),
        /** norte, leste, sul, oeste ou d0, d1… para divisórias. */
        parede: z.string(),
        /** De oeste para leste, ou de norte para sul. */
        pos: fracao,
        largura: z.number().positive().optional(),
        espelhar: z.boolean().default(false),
        paraFora: z.boolean().default(false),
      }),
    )
    .default([]),
  moveis: z
    .array(z.object({ simbolo: z.string(), parede: z.enum(LADOS), pos: fracao }))
    .default([]),
  rotulos: z.array(z.object({ texto: z.string(), x: fracao, y: fracao })).default([]),
});
export type Base = z.infer<typeof esquemaBase>;

export const ESPESSURA_PADRAO = 0.15;

export interface MedidasDoComodo {
  largura: number;
  comprimento: number;
  /** Null quando o Perito não mediu: o cômodo sai com o tamanho do modelo, sem escala. */
  origem: { largura: Medida; comprimento: Medida } | null;
}

interface TamanhoDeSimbolo {
  largura: number;
  altura: number;
}

export function montarComodo(
  base: Base,
  medidas: MedidasDoComodo,
  opcoes: { origem?: Ponto; comMoveis?: boolean; tamanho: (simbolo: string) => TamanhoDeSimbolo | undefined },
): Elemento[] {
  const { largura: l, comprimento: c } = medidas;
  const o = opcoes.origem ?? { x: 0, y: 0 };
  const p = (x: number, y: number): Ponto => ({ x: o.x + x, y: o.y + y });
  const calculada: Medida = { tipo: 'calculada' };
  const parede = (a: Ponto, b: Ponto, medida: Medida, mostrarMedida: boolean): Parede => ({
    id: novoId(),
    tipo: 'parede',
    a,
    b,
    espessura: ESPESSURA_PADRAO,
    lado: 1,
    medida,
    mostrarMedida,
    travado: false,
  });
  // Sentido horário, para a espessura ficar do lado de fora. Só a parede medida leva a medida digitada:
  // a oposta é tirada do desenho e, se aparecer, aparece como calculada.
  const norte = parede(p(0, 0), p(l, 0), medidas.origem?.largura ?? calculada, medidas.origem !== null);
  const leste = parede(p(l, 0), p(l, c), calculada, false);
  const sul = parede(p(l, c), p(0, c), calculada, false);
  const oeste = parede(p(0, c), p(0, 0), medidas.origem?.comprimento ?? calculada, medidas.origem !== null);
  const em = ([fx, fy, dx = 0, dy = 0]: readonly number[]): Ponto => p(fx! * l + dx, fy! * c + dy);
  const divisorias = base.divisorias.map((d) => parede(em(d.de), em(d.ate), calculada, false));

  const elementos: Elemento[] = [norte, leste, sul, oeste, ...divisorias];
  const porNome: Record<string, Parede | undefined> = { norte, leste, sul, oeste };
  divisorias.forEach((w, i) => (porNome[`d${i}`] = w));

  for (const ab of base.aberturas) {
    const w = porNome[ab.parede];
    const tamanho = opcoes.tamanho(ab.simbolo);
    if (!w || !tamanho) continue;
    const largura = ab.largura ?? tamanho.largura;
    const total = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    // As paredes sul e oeste correm ao contrário (leste → oeste, sul → norte).
    const crescente = w.b.x - w.a.x + (w.b.y - w.a.y) > 0;
    const posicao = prenderNaParede(w, (crescente ? ab.pos : 1 - ab.pos) * total, Math.min(largura, total * 0.9));
    elementos.push({
      id: novoId(),
      tipo: 'abertura',
      parede: w.id,
      posicao,
      largura: Math.min(largura, total * 0.9),
      simbolo: ab.simbolo,
      espelhar: ab.espelhar,
      paraFora: ab.paraFora,
      travado: false,
    });
  }

  if (opcoes.comMoveis) {
    for (const m of base.moveis) {
      const t = opcoes.tamanho(m.simbolo);
      if (!t) continue;
      const giro = { norte: 0, leste: 90, sul: 180, oeste: 270 }[m.parede];
      const total = m.parede === 'norte' || m.parede === 'sul' ? l : c;
      const fundo = m.parede === 'norte' || m.parede === 'sul' ? c : l;
      if (t.largura > total || t.altura > fundo) continue;
      const ao = Math.min(Math.max(m.pos * total, t.largura / 2), total - t.largura / 2);
      const recuo = t.altura / 2;
      const centro = { norte: p(ao, recuo), leste: p(l - recuo, ao), sul: p(ao, c - recuo), oeste: p(recuo, ao) }[m.parede];
      elementos.push({ id: novoId(), tipo: 'simbolo', simbolo: m.simbolo, ...centro, giro, largura: t.largura, altura: t.altura, espelhar: false, travado: false });
    }
  }

  for (const r of base.rotulos) {
    elementos.push({ id: novoId(), tipo: 'texto', ...p(r.x * l, r.y * c), giro: 0, texto: r.texto, tamanho: 'normal', negrito: false, travado: false });
  }
  return elementos;
}

/** Centro de uma abertura, no meio da espessura da parede. */
export const centroDaAbertura = (w: Parede, posicao: number): Ponto => pontoNaParede(w, posicao);
