// Transforma o caminho de um SVG em sequências de pontos. É o que permite tremer a linha no estilo à mão.
import type { Ponto } from '../dominio/geometria.ts';
import type { Matriz } from './svg.ts';

const QUANTOS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Separa letras e números. Nas curvas "a" as bandeiras podem vir coladas: "01" são duas. */
function ler(d: string): [string, number[]][] {
  const saida: [string, number[]][] = [];
  for (const [, letra, resto] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const arco = letra!.toLowerCase() === 'a';
    const numeros: number[] = [];
    let i = 0;
    while (i < resto!.length) {
      const bandeira = arco && [3, 4].includes(numeros.length % 7);
      const m = (bandeira ? /^[\s,]*([01])/ : /^[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/i).exec(resto!.slice(i));
      if (!m) break;
      numeros.push(Number(m[1]));
      i += m[0].length;
    }
    saida.push([letra!, numeros]);
  }
  return saida;
}

/** Pontos de um arco de elipse, sem contar o primeiro. Contas do anexo de implementação da norma do SVG. */
function arco(a: Ponto, b: Ponto, rx0: number, ry0: number, graus: number, grande: number, horario: number): Ponto[] {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  if (!rx || !ry || (a.x === b.x && a.y === b.y)) return [b];
  const f = (graus * Math.PI) / 180;
  const [cos, sen] = [Math.cos(f), Math.sin(f)];
  const [dx, dy] = [(a.x - b.x) / 2, (a.y - b.y) / 2];
  const [x, y] = [cos * dx + sen * dy, cos * dy - sen * dx];
  const falta = Math.sqrt((x * x) / (rx * rx) + (y * y) / (ry * ry));
  if (falta > 1) [rx, ry] = [rx * falta, ry * falta];
  const dentro = (rx * rx * ry * ry) / (rx * rx * y * y + ry * ry * x * x) - 1;
  const k = (grande === horario ? -1 : 1) * Math.sqrt(Math.max(0, dentro));
  const [cx1, cy1] = [(k * rx * y) / ry, (-k * ry * x) / rx];
  const [cx, cy] = [cos * cx1 - sen * cy1 + (a.x + b.x) / 2, sen * cx1 + cos * cy1 + (a.y + b.y) / 2];
  const inicio = Math.atan2((y - cy1) / ry, (x - cx1) / rx);
  let volta = Math.atan2((-y - cy1) / ry, (-x - cx1) / rx) - inicio;
  if (horario && volta < 0) volta += 2 * Math.PI;
  if (!horario && volta > 0) volta -= 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(volta) / (Math.PI / 14)));
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return b;
    const t = inicio + (volta * (i + 1)) / n;
    return { x: cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sen, y: cy + rx * Math.cos(t) * sen + ry * Math.sin(t) * cos };
  });
}

const CURVA = 8;

/** Um caminho pode ter várias partes; cada uma diz se fecha. */
export function achatar(d: string, m: Matriz = [1, 0, 0, 1, 0, 0]): { pontos: Ponto[]; fechado: boolean }[] {
  const partes: { pontos: Ponto[]; fechado: boolean }[] = [];
  let p: Ponto = { x: 0, y: 0 };
  let inicio = p;
  /** Último ponto de controle, para as curvas que continuam a anterior. */
  let antes: { tipo: string; c: Ponto } | null = null;
  const comecar = (q: Ponto) => {
    partes.push({ pontos: [q], fechado: false });
    inicio = q;
  };
  const ir = (...q: Ponto[]) => {
    if (partes.length === 0 || partes.at(-1)!.fechado) comecar(p);
    partes.at(-1)!.pontos.push(...q);
    p = q.at(-1)!;
  };
  for (const [letra, numeros] of ler(d)) {
    const tipo = letra.toLowerCase();
    const n = QUANTOS[tipo];
    if (n === undefined) throw new Error(`caminho não suportado: ${letra}`);
    if (tipo === 'z') {
      if (partes.length > 0) partes.at(-1)!.fechado = true;
      p = inicio;
      antes = null;
      continue;
    }
    for (let i = 0; i + n <= numeros.length; i += n) {
      const v = numeros.slice(i, i + n);
      const base = letra === tipo ? p : { x: 0, y: 0 };
      const em = (j: number): Ponto => ({ x: base.x + v[j]!, y: base.y + v[j + 1]! });
      const refletido = (de: string): Ponto => (antes?.tipo === de ? { x: 2 * p.x - antes.c.x, y: 2 * p.y - antes.c.y } : p);
      let controle: Ponto | null = null;
      if (tipo === 'm' && i === 0) {
        p = em(0);
        comecar(p);
      } else if (tipo === 'm' || tipo === 'l') ir(em(0));
      else if (tipo === 'h') ir({ x: base.x + v[0]!, y: p.y });
      else if (tipo === 'v') ir({ x: p.x, y: base.y + v[0]! });
      else if (tipo === 'a') ir(...arco(p, em(5), v[0]!, v[1]!, v[2]!, v[3]!, v[4]!));
      else {
        const cubica = tipo === 'c' || tipo === 's';
        const c1 = tipo === 'c' || tipo === 'q' ? em(0) : refletido(cubica ? 'c' : 'q');
        const c2 = cubica ? em(tipo === 'c' ? 2 : 0) : c1;
        const fim = em(n - 2);
        const de = p;
        controle = c2;
        ir(
          ...Array.from({ length: CURVA }, (_, k) => {
            const t = (k + 1) / CURVA;
            const u = 1 - t;
            const mistura = (a: number, b: number, c: number, f: number) => (cubica ? u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * f : u * u * a + 2 * u * t * b + t * t * f);
            return { x: mistura(de.x, c1.x, c2.x, fim.x), y: mistura(de.y, c1.y, c2.y, fim.y) };
          }),
        );
      }
      antes = controle ? { tipo: tipo === 'c' || tipo === 's' ? 'c' : 'q', c: controle } : null;
    }
  }
  return partes.map((x) => ({ ...x, pontos: x.pontos.map((q) => ({ x: m[0] * q.x + m[2] * q.y + m[4], y: m[1] * q.x + m[3] * q.y + m[5] })) }));
}
