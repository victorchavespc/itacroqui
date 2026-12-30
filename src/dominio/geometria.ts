// Geometria plana. Todas as coordenadas em metros, com y crescendo para baixo, como na tela.

export interface Ponto {
  x: number;
  y: number;
}

/** Retângulo alinhado aos eixos. */
export interface Caixa {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** Dois pontos mais próximos que isto (0,1 mm) são o mesmo ponto. */
export const PERTO = 1e-4;

export const soma = (a: Ponto, b: Ponto): Ponto => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Ponto, b: Ponto): Ponto => ({ x: a.x - b.x, y: a.y - b.y });
export const vezes = (a: Ponto, k: number): Ponto => ({ x: a.x * k, y: a.y * k });
export const escalar = (a: Ponto, b: Ponto): number => a.x * b.x + a.y * b.y;
export const vetorial = (a: Ponto, b: Ponto): number => a.x * b.y - a.y * b.x;
export const distancia = (a: Ponto, b: Ponto): number => Math.hypot(a.x - b.x, a.y - b.y);
export const mesmoPonto = (a: Ponto, b: Ponto): boolean => distancia(a, b) < PERTO;
export const meio = (a: Ponto, b: Ponto): Ponto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Direção de a para b com tamanho 1. Pontos iguais apontam para a direita. */
export function direcao(a: Ponto, b: Ponto): Ponto {
  const d = distancia(a, b);
  return d < 1e-12 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

/** Perpendicular que fica à esquerda de quem anda na direção d (na tela, com y para baixo). */
export const esquerda = (d: Ponto): Ponto => ({ x: d.y, y: -d.x });

export function girar(p: Ponto, graus: number, centro: Ponto = { x: 0, y: 0 }): Ponto {
  const r = (graus * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = p.x - centro.x;
  const dy = p.y - centro.y;
  return { x: centro.x + dx * c - dy * s, y: centro.y + dx * s + dy * c };
}

export const grausDe = (d: Ponto): number => (Math.atan2(d.y, d.x) * 180) / Math.PI;

/** Ângulo entre 0 (inclusive) e 360 (exclusive). */
export function normalizarGraus(graus: number): number {
  const g = graus % 360;
  const positivo = g < 0 ? g + 360 : g;
  return Math.abs(positivo - 360) < 1e-9 || Math.abs(positivo) < 1e-9 ? 0 : positivo;
}

export interface Projecao {
  /** Posição ao longo da reta: 0 em a, 1 em b. Pode sair desse intervalo. */
  t: number;
  ponto: Ponto;
  distancia: number;
}

/** Pé da perpendicular de p sobre a reta que passa por a e b. */
export function projetar(p: Ponto, a: Ponto, b: Ponto): Projecao {
  const v = sub(b, a);
  const quadrado = escalar(v, v);
  const t = quadrado < 1e-18 ? 0 : escalar(sub(p, a), v) / quadrado;
  const ponto = soma(a, vezes(v, t));
  return { t, ponto, distancia: distancia(p, ponto) };
}

export function distanciaAoSegmento(p: Ponto, a: Ponto, b: Ponto): number {
  const pe = projetar(p, a, b);
  if (pe.t <= 0) return distancia(p, a);
  if (pe.t >= 1) return distancia(p, b);
  return pe.distancia;
}

/** Cruzamento das retas p + t·d e q + s·e. Retas paralelas não se cruzam. */
export function cruzamento(p: Ponto, d: Ponto, q: Ponto, e: Ponto): Ponto | null {
  const det = vetorial(d, e);
  if (Math.abs(det) < 1e-9) return null;
  return soma(p, vezes(d, vetorial(sub(q, p), e) / det));
}

export function dentroDoPoligono(p: Ponto, poligono: Ponto[]): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i]!;
    const b = poligono[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro;
}

/** Área com sinal: positiva quando os pontos seguem o sentido horário na tela. */
export function areaComSinal(poligono: Ponto[]): number {
  let s = 0;
  for (let i = 0; i < poligono.length; i++) s += vetorial(poligono[i]!, poligono[(i + 1) % poligono.length]!);
  return s / 2;
}

export function caixaDosPontos(pontos: readonly Ponto[]): Caixa {
  const xs = pontos.map((p) => p.x);
  const ys = pontos.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, largura: Math.max(...xs) - x, altura: Math.max(...ys) - y };
}

/** Os quatro cantos em sentido horário, a partir do alto à esquerda. */
export const cantosDaCaixa = (c: Caixa): Ponto[] => [
  { x: c.x, y: c.y },
  { x: c.x + c.largura, y: c.y },
  { x: c.x + c.largura, y: c.y + c.altura },
  { x: c.x, y: c.y + c.altura },
];

export function unirCaixas(caixas: Caixa[]): Caixa | null {
  if (caixas.length === 0) return null;
  return caixaDosPontos(caixas.flatMap((c) => [{ x: c.x, y: c.y }, { x: c.x + c.largura, y: c.y + c.altura }]));
}

export const crescerCaixa = (c: Caixa, m: number): Caixa => ({
  x: c.x - m,
  y: c.y - m,
  largura: c.largura + 2 * m,
  altura: c.altura + 2 * m,
});

export const centroDaCaixa = (c: Caixa): Ponto => ({ x: c.x + c.largura / 2, y: c.y + c.altura / 2 });

export const contemCaixa = (fora: Caixa, dentro: Caixa, folga = 1e-6): boolean =>
  dentro.x >= fora.x - folga &&
  dentro.y >= fora.y - folga &&
  dentro.x + dentro.largura <= fora.x + fora.largura + folga &&
  dentro.y + dentro.altura <= fora.y + fora.altura + folga;

/** Os quatro cantos de um retângulo girado em torno do próprio centro, em sentido horário. */
export function cantosGirados(centro: Ponto, largura: number, altura: number, giro: number): [Ponto, Ponto, Ponto, Ponto] {
  const l = largura / 2;
  const h = altura / 2;
  const canto = (dx: number, dy: number) => girar({ x: centro.x + dx, y: centro.y + dy }, giro, centro);
  return [canto(-l, -h), canto(l, -h), canto(l, h), canto(-l, h)];
}
