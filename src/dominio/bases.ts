// Cômodos prontos. As proporções vêm do manifest.json; as medidas, do Perito.
import { z } from 'zod';
import { novoId } from './croqui.ts';
import { type Caixa, caixaDosPontos, cantosGirados, distancia, type Ponto, soma, vezes } from './geometria.ts';
import { comprimento, paraFora, pontoNaParede, prenderNaParede } from './paredes.ts';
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
  encaixe?: 'porta' | 'janela' | undefined;
}

export interface OpcoesDoComodo {
  origem?: Ponto;
  /** Encostado à direita de outro cômodo: repete a espessura da parede em comum e mostra a medida no lado livre. */
  aoLado?: { espessura: number };
  comMoveis?: boolean;
  tamanho: (simbolo: string) => TamanhoDeSimbolo | undefined;
}

export function montarComodo(base: Base, medidas: MedidasDoComodo, opcoes: OpcoesDoComodo): Elemento[] {
  const { largura: l, comprimento: c } = medidas;
  const o = opcoes.origem ?? { x: 0, y: 0 };
  const p = (x: number, y: number): Ponto => ({ x: o.x + x, y: o.y + y });
  const calculada: Medida = { tipo: 'calculada' };
  const parede = (a: Ponto, b: Ponto, medida: Medida, mostrarMedida: boolean): Parede => ({
    id: novoId(),
    tipo: 'parede',
    a,
    b,
    espessura: opcoes.aoLado?.espessura ?? ESPESSURA_PADRAO,
    lado: 1,
    medida,
    mostrarMedida,
    travado: false,
  });
  // Sentido horário, para a espessura ficar do lado de fora. Só a parede medida leva a medida digitada:
  // a oposta é tirada do desenho e, se aparecer, aparece como calculada.
  const medida = (qual: 'largura' | 'comprimento' | null) => [(qual && medidas.origem?.[qual]) ?? calculada, qual !== null && medidas.origem !== null] as const;
  const lateral = opcoes.aoLado ? 'leste' : 'oeste';
  const norte = parede(p(0, 0), p(l, 0), ...medida('largura'));
  const leste = parede(p(l, 0), p(l, c), ...medida(lateral === 'leste' ? 'comprimento' : null));
  const sul = parede(p(l, c), p(0, c), ...medida(null));
  const oeste = parede(p(0, c), p(0, 0), ...medida(lateral === 'oeste' ? 'comprimento' : null));
  const elementos: Elemento[] = [norte, leste, sul, oeste];
  const porNome = { norte, leste, sul, oeste };
  const ocupados: Caixa[] = [];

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
    // Nada na frente da porta, que precisa abrir.
    if (tamanho.encaixe === 'porta') {
      const dentro = vezes(paraFora(w), -(ab.paraFora ? largura / 2 : largura));
      const [a, b] = [pontoNaParede(w, posicao - largura / 2), pontoNaParede(w, posicao + largura / 2)];
      ocupados.push(caixaDosPontos([a, b, soma(a, dentro), soma(b, dentro)]));
    }
  }

  if (!opcoes.comMoveis) return elementos;
  for (const m of base.moveis) {
    const t = opcoes.tamanho(m.simbolo);
    if (!t) continue;
    // Cômodo menor que o do modelo: o móvel escorrega pela parede até caber, e só então tenta as outras paredes,
    // no lugar mais perto do original. Se não couber em nenhuma, fica de fora.
    const lugares = (lado: (typeof LADOS)[number], pos: number) => {
      const deitado = lado === 'norte' || lado === 'sul';
      const [total, fundo] = deitado ? [l, c] : [c, l];
      const [menor, maior, recuo] = [t.largura / 2, total - t.largura / 2, t.altura / 2];
      if (menor > maior || t.altura > fundo) return [];
      const giro = { norte: 0, leste: 90, sul: 180, oeste: 270 }[lado];
      const ideal = Math.min(Math.max(pos * total, menor), maior);
      return Array.from({ length: Math.ceil((maior - menor) / PASSO) + 1 }, (_, i) => i * PASSO)
        .flatMap((d) => [ideal + d, ideal - d])
        .filter((ao) => ao > menor - 1e-9 && ao < maior + 1e-9)
        .map((ao) => {
          const centro = { norte: p(ao, recuo), leste: p(l - recuo, ao), sul: p(ao, c - recuo), oeste: p(recuo, ao) }[lado];
          return { centro, giro, caixa: caixaDosPontos(cantosGirados(centro, t.largura, t.altura, giro)) };
        });
    };
    const cabe = ({ caixa }: { caixa: Caixa }) => !ocupados.some((x) => seTocam(x, caixa));
    const original = { norte: p(m.pos * l, 0), leste: p(l, m.pos * c), sul: p(m.pos * l, c), oeste: p(0, m.pos * c) }[m.parede];
    const perto = (x: { centro: Ponto }) => distancia(x.centro, original);
    const livre =
      lugares(m.parede, m.pos).find(cabe) ??
      LADOS.flatMap((lado) => lugares(lado, 0))
        .filter(cabe)
        .sort((x, y) => perto(x) - perto(y))[0];
    if (!livre) continue;
    ocupados.push(livre.caixa);
    elementos.push({ id: novoId(), tipo: 'simbolo', simbolo: m.simbolo, ...livre.centro, giro: livre.giro, largura: t.largura, altura: t.altura, espelhar: false, travado: false });
  }
  return elementos;
}

/** De quanto em quanto se procura lugar para um móvel, em metros. */
const PASSO = 0.01;

const seTocam = (a: Caixa, b: Caixa): boolean =>
  a.x + a.largura > b.x + 0.001 && b.x + b.largura > a.x + 0.001 && a.y + a.altura > b.y + 0.001 && b.y + b.altura > a.y + 0.001;
