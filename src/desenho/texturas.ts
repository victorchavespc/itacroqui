// Texturas de piso, desenhadas aqui mesmo. São em milímetros de papel, para continuarem legíveis em qualquer escala.
export type Textura = 'terra' | 'calcamento' | 'asfalto' | 'grama' | 'concreto' | 'lapis';

/** Lado do ladrilho, em milímetros de papel, e quantos pixels cada milímetro tem. */
const LADO_MM = 36;
const PX_POR_MM = 10;
const LADO = LADO_MM * PX_POR_MM;

/** Sorteio que sai sempre igual: a mesma folha é desenhada do mesmo jeito na tela e na imagem. */
function sorteio(semente: number): () => number {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

type Desenhar = (ctx: CanvasRenderingContext2D, tinta: string, sortear: () => number) => void;

/** Repete o que passa da beirada do outro lado, para o ladrilho emendar. */
function emendar(x: number, y: number, folga: number, desenhar: (x: number, y: number) => void): void {
  for (const dx of [0, x < folga ? LADO : x > LADO - folga ? -LADO : null])
    for (const dy of [0, y < folga ? LADO : y > LADO - folga ? -LADO : null]) if (dx !== null && dy !== null) desenhar(x + dx, y + dy);
}

const pontinhos =
  (quantos: number, menor: number, maior: number, fraco: number, forte: number): Desenhar =>
  (ctx, tinta, sortear) => {
    ctx.fillStyle = tinta;
    for (let i = 0; i < quantos; i++) {
      const r = (menor + sortear() * (maior - menor)) * PX_POR_MM;
      ctx.globalAlpha = fraco + sortear() * (forte - fraco);
      emendar(sortear() * LADO, sortear() * LADO, r, (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };

const DESENHOS: Record<Textura, Desenhar> = {
  // Pontos e tracinhos curtos, sem direção.
  terra: (ctx, tinta, sortear) => {
    pontinhos(150, 0.07, 0.17, 0.35, 0.8)(ctx, tinta, sortear);
    ctx.strokeStyle = tinta;
    ctx.lineWidth = 0.16 * PX_POR_MM;
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const [l, g] = [(0.7 + sortear() * 1.1) * PX_POR_MM, (sortear() - 0.5) * 0.8];
      ctx.globalAlpha = 0.4 + sortear() * 0.3;
      emendar(sortear() * LADO, sortear() * LADO, 2 * PX_POR_MM, (x, y) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + l / 2, y + g * l - 2, x + l, y + g * l * 0.4);
        ctx.stroke();
      });
    }
  },
  // Fiadas de pedra desencontradas.
  calcamento: (ctx, tinta) => {
    const [fiadas, pedras] = [20, 12];
    const [h, l] = [LADO / fiadas, LADO / pedras];
    ctx.strokeStyle = tinta;
    ctx.lineWidth = 0.14 * PX_POR_MM;
    ctx.beginPath();
    for (let i = 0; i < fiadas; i++) {
      ctx.moveTo(0, i * h + 0.5);
      ctx.lineTo(LADO, i * h + 0.5);
      for (let j = 0; j < pedras; j++) {
        const x = (j + (i % 2 ? 0.5 : 0)) * l + 0.5;
        ctx.moveTo(x, i * h);
        ctx.lineTo(x, (i + 1) * h);
      }
    }
    ctx.stroke();
  },
  asfalto: pontinhos(2600, 0.04, 0.13, 0.08, 0.3),
  concreto: pontinhos(700, 0.04, 0.12, 0.06, 0.2),
  grama: (ctx, tinta, sortear) => {
    ctx.strokeStyle = tinta;
    ctx.lineWidth = 0.18 * PX_POR_MM;
    ctx.lineCap = 'round';
    for (let i = 0; i < 420; i++) {
      const [l, g] = [(0.5 + sortear() * 0.9) * PX_POR_MM, (sortear() - 0.5) * 1.4];
      ctx.globalAlpha = 0.15 + sortear() * 0.4;
      emendar(sortear() * LADO, sortear() * LADO, 2 * PX_POR_MM, (x, y) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + g * l, y - l);
        ctx.stroke();
      });
    }
  },
  // Sombra de lápis: riscos inclinados, uns mais fortes que outros.
  lapis: (ctx, tinta, sortear) => {
    ctx.strokeStyle = tinta;
    ctx.lineCap = 'round';
    const passo = LADO / 24;
    for (let i = 0; i < 24; i++) {
      ctx.lineWidth = (0.12 + sortear() * 0.14) * PX_POR_MM;
      ctx.globalAlpha = 0.35 + sortear() * 0.4;
      const x = i * passo + (sortear() - 0.5) * 3;
      for (const dx of [-LADO, 0]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, LADO);
        ctx.lineTo(x + dx + LADO, 0);
        ctx.stroke();
      }
    }
  },
};

const ladrilhos = new Map<string, HTMLCanvasElement>();

function ladrilho(nome: Textura, tinta: string): HTMLCanvasElement {
  const chave = `${nome}${tinta}`;
  let tela = ladrilhos.get(chave);
  if (!tela) {
    tela = document.createElement('canvas');
    tela.width = LADO;
    tela.height = LADO;
    DESENHOS[nome](tela.getContext('2d')!, tinta, sorteio(nome.length * 7919));
    ladrilhos.set(chave, tela);
  }
  return tela;
}

/** Preenche o caminho atual. `origem` é um ponto fixo do local, em unidades de papel: a textura não anda com a folha. */
export function texturizar(ctx: CanvasRenderingContext2D, nome: Textura, tinta: string, porMm: number, origem: { x: number; y: number }): void {
  const padrao = ctx.createPattern(ladrilho(nome, tinta), 'repeat')!;
  const lado = LADO_MM * porMm;
  padrao.setTransform(new DOMMatrix().translate(origem.x % lado, origem.y % lado).scale(porMm / PX_POR_MM));
  ctx.fillStyle = padrao;
  ctx.fill();
}
