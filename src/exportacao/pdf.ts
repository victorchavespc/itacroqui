// PDF em A4, escrito aqui mesmo: os dados do caso, a imagem do croqui com 16 cm e a tabela de vestígios.
import { zlibSync } from 'fflate';
import { dadosPreenchidos } from '../dominio/dados.ts';
import { LARGURA_PX } from '../dominio/escala.ts';
import { tabelaDeVestigios, TITULOS } from '../dominio/tabela.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { folhaEmCanvas } from '../desenho/folha.ts';

const PONTOS_POR_MM = 72 / 25.4;
const A4 = { largura: 210, altura: 297 };
const MARGEM = { lado: 25, topo: 20, pe: 20 };
const UTIL = A4.largura - 2 * MARGEM.lado;

// ---------------------------------------------------------------- texto

/** Larguras da Helvetica, que todo leitor de PDF tem (é a Arial do Word), do espaço ao til. Em milésimos da altura. */
const NORMAL =
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'
    .split(' ')
    .map(Number);
const NEGRITO =
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'
    .split(' ')
    .map(Number);

/** Sinais fora do alfabeto básico que têm lugar na tabela de letras do Windows, usada pelo PDF. */
const ESPECIAIS: Record<string, number> = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

/** Código de cada letra no PDF. O que não existe nele vira interrogação, para não sumir sem aviso. */
export function codigos(texto: string): number[] {
  return [...texto.normalize('NFC')].map((letra) => {
    const c = letra.codePointAt(0)!;
    if (letra === '≈') return 0x7e;
    return ESPECIAIS[letra] ?? ((c >= 0x20 && c < 0x7f) || (c >= 0xa0 && c <= 0xff) ? c : 0x3f);
  });
}

/** Largura do texto em milímetros. */
export function larguraNoPdf(texto: string, tamanho: number, negrito = false): number {
  const larguras = negrito ? NEGRITO : NORMAL;
  let soma = 0;
  for (const letra of texto.normalize('NFC')) {
    // A letra com acento tem a largura da letra sem ele.
    const base = letra.normalize('NFD').codePointAt(0)!;
    soma += larguras[base - 32] ?? 556;
  }
  return ((soma / 1000) * tamanho) / PONTOS_POR_MM;
}

export function quebrar(texto: string, largura: number, tamanho: number, negrito = false): string[] {
  const linhas: string[] = [];
  for (const paragrafo of texto.split('\n')) {
    let linha = '';
    for (let palavra of paragrafo.split(' ')) {
      // Palavra maior que a coluna é cortada onde couber.
      while (larguraNoPdf(palavra, tamanho, negrito) > largura && palavra.length > 1) {
        let n = palavra.length - 1;
        while (n > 1 && larguraNoPdf(palavra.slice(0, n), tamanho, negrito) > largura) n--;
        if (linha) linhas.push(linha);
        linha = '';
        linhas.push(palavra.slice(0, n));
        palavra = palavra.slice(n);
      }
      const junto = linha ? `${linha} ${palavra}` : palavra;
      if (linha && larguraNoPdf(junto, tamanho, negrito) > largura) {
        linhas.push(linha);
        linha = palavra;
      } else linha = junto;
    }
    linhas.push(linha);
  }
  return linhas;
}

// ---------------------------------------------------------------- o arquivo

export interface ImagemDoPdf {
  largura: number;
  altura: number;
  bytes: Uint8Array;
  /** Pontos compactados ou uma foto JPEG. */
  filtro: 'FlateDecode' | 'DCTDecode';
}

const n = (v: number): string => String(Number(v.toFixed(3)));
const hexa = (texto: string): string => `<${codigos(texto).map((c) => c.toString(16).padStart(2, '0')).join('')}>`;

/** Páginas em milímetros, a partir do canto de cima. */
export class Pdf {
  private paginas: string[][] = [];
  private imagens: ImagemDoPdf[] = [];

  novaPagina(): void {
    this.paginas.push([]);
  }

  get quantas(): number {
    return this.paginas.length;
  }

  private escrever(comando: string, pagina = this.paginas.length - 1): void {
    this.paginas[pagina]!.push(comando);
  }

  /** `y` é a linha de base do texto. */
  texto(x: number, y: number, texto: string, tamanho: number, { negrito = false, cinza = 0, pagina }: { negrito?: boolean; cinza?: number; pagina?: number } = {}): void {
    const [px, py] = [x * PONTOS_POR_MM, (A4.altura - y) * PONTOS_POR_MM];
    this.escrever(`BT /${negrito ? 'F2' : 'F1'} ${tamanho} Tf ${cinza} g ${n(px)} ${n(py)} Td ${hexa(texto)} Tj ET`, pagina);
  }

  linha(x1: number, y1: number, x2: number, y2: number, espessura = 0.2): void {
    const [a, b] = [`${n(x1 * PONTOS_POR_MM)} ${n((A4.altura - y1) * PONTOS_POR_MM)}`, `${n(x2 * PONTOS_POR_MM)} ${n((A4.altura - y2) * PONTOS_POR_MM)}`];
    this.escrever(`${n(espessura * PONTOS_POR_MM)} w 0 G ${a} m ${b} l S`);
  }

  imagem(imagem: ImagemDoPdf, x: number, y: number, largura: number, altura: number): void {
    this.imagens.push(imagem);
    const [l, h] = [largura * PONTOS_POR_MM, altura * PONTOS_POR_MM];
    this.escrever(`q ${n(l)} 0 0 ${n(h)} ${n(x * PONTOS_POR_MM)} ${n((A4.altura - y - altura) * PONTOS_POR_MM)} cm /I${this.imagens.length} Do Q`);
  }

  terminar(titulo: string): Uint8Array<ArrayBuffer> {
    const letras = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
    const objetos: Uint8Array[][] = [];
    const novo = (...partes: (string | Uint8Array)[]): number => objetos.push(partes.map((p) => (typeof p === 'string' ? letras(p) : p)));
    // 1: catálogo, 2: lista de páginas, 3 e 4: letras. Os números são usados antes de os objetos existirem.
    novo('<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>');
    const primeira = 5 + this.imagens.length;
    novo(`<< /Type /Pages /Count ${this.paginas.length} /Kids [${this.paginas.map((_, i) => `${primeira + 2 * i} 0 R`).join(' ')}] >>`);
    for (const fonte of ['Helvetica', 'Helvetica-Bold']) novo(`<< /Type /Font /Subtype /Type1 /BaseFont /${fonte} /Encoding /WinAnsiEncoding >>`);
    for (const i of this.imagens) {
      novo(
        `<< /Type /XObject /Subtype /Image /Width ${i.largura} /Height ${i.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${i.filtro} /Length ${i.bytes.length} >>\nstream\n`,
        i.bytes,
        '\nendstream',
      );
    }
    const recursos = `<< /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${this.imagens.map((_, i) => `/I${i + 1} ${5 + i} 0 R`).join(' ')} >> >>`;
    const tamanho = `${n(A4.largura * PONTOS_POR_MM)} ${n(A4.altura * PONTOS_POR_MM)}`;
    for (const comandos of this.paginas) {
      const conteudo = zlibSync(letras(comandos.join('\n')));
      const id = novo(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tamanho}] /Resources ${recursos} /Contents ${objetos.length + 2} 0 R >>`);
      novo(`<< /Filter /FlateDecode /Length ${conteudo.length} >>\nstream\n`, conteudo, '\nendstream');
      if (id % 2 !== primeira % 2) throw new Error('páginas fora de ordem');
    }
    // Título em UTF-16, para os acentos valerem em qualquer leitor.
    const emHexa = [...titulo].flatMap((c) => c.split('')).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    const info = novo(`<< /Title <feff${emHexa}> /Producer (itacroqui) >>`);

    const partes: Uint8Array[] = [Uint8Array.from([...letras('%PDF-1.4\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10])];
    let onde = partes[0]!.length;
    const por = (b: Uint8Array) => {
      partes.push(b);
      onde += b.length;
    };
    const inicios = objetos.map((o, i) => {
      const inicio = onde;
      por(letras(`${i + 1} 0 obj\n`));
      o.forEach(por);
      por(letras('\nendobj\n'));
      return inicio;
    });
    const tabela = onde;
    por(letras(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${inicios.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}`));
    por(letras(`trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${tabela}\n%%EOF\n`));
    const saida = new Uint8Array(onde);
    let i = 0;
    for (const p of partes) {
      saida.set(p, i);
      i += p.length;
    }
    return saida;
  }
}

// ---------------------------------------------------------------- a folha do croqui

const CORPO = 10;
const ENTRELINHA = 4.6;

export function montarPdf(croqui: Croqui, imagem: ImagemDoPdf): Uint8Array<ArrayBuffer> {
  const pdf = new Pdf();
  let y = 0;
  const pagina = () => {
    pdf.novaPagina();
    y = MARGEM.topo;
  };
  const fim = A4.altura - MARGEM.pe;
  const cabe = (altura: number) => {
    if (y + altura <= fim) return true;
    pagina();
    return false;
  };
  pagina();

  const dados = dadosPreenchidos(croqui.dados);
  if (dados.length > 0) {
    const coluna = Math.max(...dados.map((d) => larguraNoPdf(`${d.nome}:`, CORPO, true))) + 3;
    for (const { nome, valor } of dados) {
      const linhas = quebrar(valor, UTIL - coluna, CORPO);
      pdf.texto(MARGEM.lado, y + 3.6, `${nome}:`, CORPO, { negrito: true });
      linhas.forEach((l, i) => pdf.texto(MARGEM.lado + coluna, y + 3.6 + i * ENTRELINHA, l, CORPO));
      y += linhas.length * ENTRELINHA + 0.6;
    }
    y += 1.5;
    pdf.linha(MARGEM.lado, y, MARGEM.lado + UTIL, y);
    y += 5;
  }

  // Com 16 cm de largura, como no Word; mais estreita só quando não cabe na altura da página.
  const proporcao = imagem.altura / imagem.largura;
  const espaco = fim - y;
  if (UTIL * proporcao > espaco && espaco < 110) pagina();
  const altura = Math.min(UTIL * proporcao, fim - y);
  const largura = altura / proporcao;
  pdf.imagem(imagem, MARGEM.lado + (UTIL - largura) / 2, y, largura, altura);
  y += altura + 8;

  const tabela = tabelaDeVestigios(croqui);
  if (tabela.linhas.length > 0) {
    const larguras = [14, 78, UTIL - 92];
    const folga = 1.6;
    const linhaDaTabela = (celulas: string[], negrito: boolean) => {
      const partes = celulas.map((c, i) => quebrar(c, larguras[i]! - 2 * folga, CORPO, negrito));
      const alto = Math.max(...partes.map((p) => p.length)) * ENTRELINHA + 1.6;
      if (!cabe(alto) && !negrito) linhaDaTabela([...TITULOS], true);
      const x0 = MARGEM.lado;
      partes.forEach((linhas, i) => {
        const x = x0 + larguras.slice(0, i).reduce((s, l) => s + l, 0);
        linhas.forEach((l, j) => pdf.texto(x + folga, y + 4.2 + j * ENTRELINHA, l, CORPO, { negrito }));
      });
      const bordas = [0, larguras[0]!, larguras[0]! + larguras[1]!, UTIL];
      for (const b of bordas) pdf.linha(x0 + b, y, x0 + b, y + alto);
      pdf.linha(x0, y, x0 + UTIL, y);
      pdf.linha(x0, y + alto, x0 + UTIL, y + alto);
      y += alto;
    };
    cabe(24);
    linhaDaTabela([...TITULOS], true);
    for (const l of tabela.linhas) linhaDaTabela([String(l.numero), l.descricao, l.amarracao], false);
    y += 2;
    for (const nota of tabela.notas) {
      for (const linha of quebrar(nota, UTIL, CORPO - 1)) {
        cabe(ENTRELINHA);
        pdf.texto(MARGEM.lado, y + 3.6, linha, CORPO - 1);
        y += ENTRELINHA;
      }
    }
  }

  if (pdf.quantas > 1) {
    for (let i = 0; i < pdf.quantas; i++) {
      const texto = `${i + 1} de ${pdf.quantas}`;
      pdf.texto(A4.largura - MARGEM.lado - larguraNoPdf(texto, 9), A4.altura - 11, texto, 9, { cinza: 0.35, pagina: i });
    }
  }
  return pdf.terminar(croqui.titulo || 'Croqui');
}

/** Tira a transparência: a folha já é branca, e o PDF guarda só vermelho, verde e azul. */
function pontosDaImagem(tela: HTMLCanvasElement): Uint8Array {
  const { data } = tela.getContext('2d')!.getImageData(0, 0, tela.width, tela.height);
  const saida = new Uint8Array((data.length / 4) * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    saida[j++] = data[i]!;
    saida[j++] = data[i + 1]!;
    saida[j++] = data[i + 2]!;
  }
  return saida;
}

export async function gerarPdf(croqui: Croqui): Promise<Blob> {
  const tela = folhaEmCanvas(croqui, LARGURA_PX, { transparente: false });
  const { width: largura, height: altura } = tela;
  const temFoto = croqui.saida.estilo === 'realista' || croqui.elementos.some((e) => e.tipo === 'imagem');
  let imagem: ImagemDoPdf;
  if (temFoto) {
    const jpeg = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, 'image/jpeg', 0.93));
    if (!jpeg) throw new Error('o navegador não conseguiu gerar a imagem');
    imagem = { largura, altura, bytes: new Uint8Array(await jpeg.arrayBuffer()), filtro: 'DCTDecode' };
  } else imagem = { largura, altura, bytes: zlibSync(pontosDaImagem(tela), { level: 4 }), filtro: 'FlateDecode' };
  tela.width = tela.height = 0;
  return new Blob([montarPdf(croqui, imagem)], { type: 'application/pdf' });
}
