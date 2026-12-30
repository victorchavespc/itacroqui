// Quadriculado de apoio. O lado do quadrado é em metros do local.
import { metrosPorMm } from './escala.ts';
import type { Ponto } from './geometria.ts';
import type { Croqui } from './tipos.ts';

export const LADOS_DA_GRADE = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100] as const;
/** Menor quadrado que ainda ajuda, em milímetros de papel. */
const MENOR_MM = 6;

/** Lado digitado pelo Perito, ou o menor valor redondo que fica legível nesta folha. */
export function ladoDaGrade(croqui: Croqui): number {
  if (croqui.grade.lado !== null) return croqui.grade.lado;
  const mm = metrosPorMm(croqui.folha);
  return LADOS_DA_GRADE.find((l) => l / mm >= MENOR_MM) ?? LADOS_DA_GRADE.at(-1)!;
}

/** Quadrado pequeno demais viraria um borrão: desenha de 2 em 2, de 5 em 5… */
export function ladoDesenhado(croqui: Croqui): number {
  const [lado, mm] = [ladoDaGrade(croqui), metrosPorMm(croqui.folha)];
  for (const vezes of [1, 2, 5, 10, 20, 50, 100]) if ((lado * vezes) / mm >= 2) return lado * vezes;
  return lado * 1000;
}

export const naGrade = (p: Ponto, lado: number): Ponto => ({
  x: Number((Math.round(p.x / lado) * lado).toFixed(6)),
  y: Number((Math.round(p.y / lado) * lado).toFixed(6)),
});
