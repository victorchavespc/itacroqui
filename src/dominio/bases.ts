// Cômodos prontos. As proporções vêm do manifest.json; as medidas, do Perito.
import { z } from 'zod';
import { novoId } from './croqui.ts';
import { type Caixa, caixaDosPontos, cantosGirados, type Ponto } from './geometria.ts';
import { comprimento, prenderNaParede } from './paredes.ts';
import type { Elemento, Medida, Parede } from './tipos.ts';

const LADOS = ['norte', 'leste', 'sul', 'oeste'] as const;
/** Posição ao longo da parede: 0 numa ponta, 1 na outra. */
const fracao = z.number().min(0).max(1);

export const esquemaBase = z.object({
  id: z.string(),
  nome: z.string(),
  /** Completa o título: "Croqui 01: Planta baixa do quarto". */
  titulo: z.string(),
  largura: z.number().positive(),
  comprimento: z.number().positive(),
  /** Categoria de símbolos que abre primeiro. */
  categoria: z.string().optional(),
  aberturas: z
    .array(
      z.object({
        simbolo: z.string(),
        parede: z.enum(LADOS),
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
  const elementos: Elemento[] = [norte, leste, sul, oeste];
  const porNome = { norte, leste, sul, oeste };

  for (const ab of base.aberturas) {
    const w = porNome[ab.parede];
    const tamanho = opcoes.tamanho(ab.simbolo);
    if (!tamanho) continue;
    const total = comprimento(w);
    const largura = Math.min(ab.largura ?? tamanho.largura, total * 0.9);
    // As paredes sul e oeste correm ao contrário (leste → oeste, sul → norte).
    const crescente = ab.parede === 'norte' || ab.parede === 'leste';
    const posicao = prenderNaParede(w, (crescente ? ab.pos : 1 - ab.pos) * total, largura);
    elementos.push({
      id: novoId(),
      tipo: 'abertura',
      parede: w.id,
      posicao,
      largura,
      simbolo: ab.simbolo,
      espelhar: ab.espelhar,
      paraFora: ab.paraFora,
      travado: false,
    });
  }

  if (!opcoes.comMoveis) return elementos;
  const ocupados: Caixa[] = [];
  for (const m of base.moveis) {
    const t = opcoes.tamanho(m.simbolo);
    if (!t) continue;
    const deitado = m.parede === 'norte' || m.parede === 'sul';
    const [total, fundo] = deitado ? [l, c] : [c, l];
    if (t.largura > total || t.altura > fundo) continue;
    const ao = Math.min(Math.max(m.pos * total, t.largura / 2), total - t.largura / 2);
    const recuo = t.altura / 2;
    const centro = { norte: p(ao, recuo), leste: p(l - recuo, ao), sul: p(ao, c - recuo), oeste: p(recuo, ao) }[m.parede];
    const giro = { norte: 0, leste: 90, sul: 180, oeste: 270 }[m.parede];
    const caixa = caixaDosPontos(cantosGirados(centro, t.largura, t.altura, giro));
    // Cômodo menor que o do modelo: o móvel que não cabe fica de fora.
    if (ocupados.some((o) => seTocam(o, caixa))) continue;
    ocupados.push(caixa);
    elementos.push({ id: novoId(), tipo: 'simbolo', simbolo: m.simbolo, ...centro, giro, largura: t.largura, altura: t.altura, espelhar: false, travado: false });
  }
  return elementos;
}

const seTocam = (a: Caixa, b: Caixa): boolean =>
  a.x + a.largura > b.x + 0.01 && b.x + b.largura > a.x + 0.01 && a.y + a.altura > b.y + 0.01 && b.y + b.altura > a.y + 0.01;
