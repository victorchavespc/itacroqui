// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifesto from '../../biblioteca/manifest.json';
import { acharSimbolo, arteDoSimbolo, bases, buscarSimbolos, categorias, simbolos, vias } from '../../src/biblioteca/biblioteca.ts';
import { lerSvg } from '../../src/biblioteca/svg.ts';

describe('manifest.json', () => {
  it('nenhum item foi ignorado por erro', () => {
    expect(simbolos).toHaveLength(manifesto.simbolos.length);
    expect(bases).toHaveLength(manifesto.bases.length);
    expect(vias).toHaveLength(manifesto.vias.length);
    expect(new Set(simbolos.map((s) => s.id)).size).toBe(simbolos.length);
    expect(simbolos.every((s) => categorias.some((c) => c.id === s.categoria))).toBe(true);
  });

  it('todo arquivo da pasta está no manifesto', () => {
    const arquivos = readdirSync('biblioteca', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(svg|png|jpe?g|webp)$/.test(f));
    expect(arquivos.map((f) => f.replaceAll('\\', '/')).filter((f) => !simbolos.some((s) => s.arquivo === f))).toEqual([]);
  });

  it('os cômodos usam símbolos que existem', () => {
    for (const b of bases) {
      for (const a of b.aberturas) expect(acharSimbolo(a.simbolo)?.encaixe, `${b.id}: ${a.simbolo}`).toBeDefined();
      for (const m of b.moveis) expect(acharSimbolo(m.simbolo), `${b.id}: ${m.simbolo}`).toBeDefined();
    }
  });
});

describe('símbolos', () => {
  it.each(simbolos.map((s) => [s.id, s] as const))('%s', (_, s) => {
    const arte = arteDoSimbolo(s.id)!;
    expect(arte.tipo, 'deveria ser desenhado em traços').toBe('tracos');
    if (arte.tipo !== 'tracos') return;
    // O tamanho no manifesto acompanha a proporção do desenho.
    expect(arte.desenho.largura / arte.desenho.altura).toBeCloseTo(s.largura / s.altura, 1);
    // Só tinta, branco e cinza: legível em preto e branco.
    const cores = new Set(arte.desenho.tracos.flatMap((t) => [t.fundo, t.linha]).filter(Boolean));
    for (const cor of cores) expect(['#fff', '#e6e7e6', '#33383d', '#15181b']).toContain(cor);
  });

  it('nenhum arquivo busca nada fora dele', () => {
    for (const s of simbolos) {
      const codigo = readFileSync(`biblioteca/${s.arquivo}`, 'utf8').replace('http://www.w3.org/2000/svg', '');
      expect(codigo).not.toMatch(/https?:|href|<script|<image|data:/i);
    }
  });

  it('nomes neutros, que só descrevem', () => {
    for (const s of simbolos) expect(`${s.nome} ${s.descricao ?? ''}`.toLowerCase()).not.toMatch(/sangue|v[ií]tima|autor|tiro|homic|suic|crime/);
  });
});

describe('busca', () => {
  const nomes = (t: string) => buscarSimbolos(simbolos, t).map((s) => s.id);
  it('ignora acento e acha por palavra parecida', () => {
    expect(nomes('sofa')).toContain('sofa-de-3-lugares');
    expect(nomes('MUNIÇÃO')).toEqual(expect.arrayContaining(['estojo', 'projetil', 'cartucho']));
    expect(nomes('xyz')).toEqual([]);
  });
  it('mostra primeiro o que começa com o que foi digitado', () => {
    expect(nomes('cade')[0]).toBe('cadeira');
    expect(nomes('mesa')[0]).toBe('mesa-de-centro');
  });
});

describe('leitura de SVG', () => {
  const svg = (corpo: string, raiz = 'stroke="#000" stroke-width="2"') => lerSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20" ${raiz}>${corpo}</svg>`);
  it('herda estilo, mede a espessura pela linha principal e aplica giro', () => {
    const d = svg('<g transform="translate(5 5) rotate(90)"><path stroke-width="1" fill="none" d="M0 0H3"/></g>');
    expect(d).toMatchObject({ largura: 10, altura: 20 });
    expect(d.tracos[0]).toMatchObject({ espessura: 0.5, fundo: null, linha: '#000' });
    expect(d.tracos[0]!.matriz.map((n) => Math.round(n * 1e6) / 1e6 + 0)).toEqual([0, 1, -1, 0, 5, 5]);
  });
  it.each(['<text>a</text>', '<rect width="1" height="1" class="a"/>', '<rect fill="url(#g)" width="1" height="1"/>', '<use/>'])('recusa %s, que vira imagem', (corpo) => {
    expect(() => svg(corpo)).toThrow();
  });
});
