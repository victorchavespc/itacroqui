// Pessoas e animais: bonecos de uma cor só, sem rosto nem roupa. Mostram lugar e posição, nada mais.
import { Group, type Object3D } from 'three';
import { bola, caixa, cano, juntar, type P3 } from './pecas.ts';

const BONECO = '#b9b0a2';

function cabeca(onde: P3, capacete = false): Object3D {
  const [x, y, z] = onde;
  const g = juntar(bola(0.1, BONECO, onde, [0.86, 1.15, 1]));
  if (capacete) g.add(bola(0.135, '#4a5157', [x, y + 0.02, z], [0.95, 1.02, 1.08]));
  return g;
}

/** De pé, de frente para o alto da folha, com os pés na origem. Os braços abertos servem ao boneco deitado. */
function emPe(abertura = 0.08): Group {
  const g = juntar(cano([0, 0.98, 0], [0, 1.36, 0], 0.13, BONECO, 0.15), cano([0, 1.45, 0], [0, 1.52, 0], 0.05, BONECO), cabeca([0, 1.63, -0.01]));
  for (const s of [-1, 1]) {
    g.add(cano([s * 0.09, 0.92, 0], [s * 0.1, 0.5, -0.01], 0.075, BONECO, 0.058), cano([s * 0.1, 0.5, -0.01], [s * 0.11, 0.08, 0.02], 0.055, BONECO, 0.04));
    g.add(caixa(0.085, 0.07, 0.24, BONECO, [s * 0.11, 0, -0.05]));
    g.add(cano([s * 0.19, 1.4, 0], [s * (0.22 + abertura), 1.12, 0.01], 0.048, BONECO, 0.04), cano([s * (0.22 + abertura), 1.12, 0.01], [s * (0.23 + 1.5 * abertura), 0.86, -0.05], 0.038, BONECO, 0.032));
  }
  return g;
}

export function pessoaSentada({ quadril, maos, pes, capacete }: { quadril: P3; maos: P3; pes: P3; capacete: boolean }): Object3D {
  const [, y, z] = quadril;
  const ombro: P3 = [0, y + 0.48, z - 0.12];
  const g = juntar(cano([0, y + 0.06, z], [0, y + 0.42, z - 0.1], 0.12, BONECO, 0.14), cano(ombro, [0, y + 0.56, z - 0.14], 0.05, BONECO), cabeca([0, y + 0.68, z - 0.16], capacete));
  for (const s of [-1, 1]) {
    const joelho: P3 = [s * 0.2, y + 0.02, z - 0.4];
    const cotovelo: P3 = [s * 0.27, y + 0.26, z - 0.16];
    g.add(cano([s * 0.1, y + 0.02, z], joelho, 0.075, BONECO, 0.058), cano(joelho, [s * pes[0], pes[1] + 0.05, pes[2]], 0.055, BONECO, 0.04));
    g.add(cano([s * 0.18, y + 0.44, z - 0.11], cotovelo, 0.048, BONECO, 0.04), cano(cotovelo, [s * maos[0], maos[1], maos[2]], 0.038, BONECO, 0.032));
  }
  return g;
}

/** Null quando o símbolo não é de pessoa. O corpo deitado tem a cabeça para o alto da folha. */
export function pessoa(id: string): Object3D | null {
  if (id === 'pessoa-em-pe') return emPe();
  const lado = { 'cadaver-em-decubito-dorsal': Math.PI, 'cadaver-em-decubito-ventral': 0, 'cadaver-em-decubito-lateral-direito': Math.PI / 2, 'cadaver-em-decubito-lateral-esquerdo': -Math.PI / 2 }[id];
  if (lado === undefined) return null;
  const boneco = emPe(id.includes('lateral') ? -0.02 : 0.12);
  // Gira em torno do próprio eixo, depois deita.
  boneco.rotation.y = lado;
  const deitado = juntar(boneco);
  deitado.rotation.x = -Math.PI / 2;
  deitado.position.set(0, id.includes('lateral') ? 0.24 : 0.15, 0.87);
  return juntar(deitado);
}

interface Bicho {
  cor: string;
  corpo: { raio: number; comprimento: number; altura: number; achatado: number };
  pescoco: readonly [P3, P3, number];
  cabeca: { onde: P3; raio: number; escala: P3 };
  focinho?: { onde: P3; raio: number; escala: P3 };
  orelhas: readonly [number, number, number, number];
  pata: number;
  rabo: readonly [P3, P3, number];
  chifres?: boolean;
  crina?: string;
}

const BICHOS: Record<string, Bicho> = {
  cavalo: {
    cor: '#7d4a28',
    corpo: { raio: 0.3, comprimento: 1.15, altura: 1.15, achatado: 0.86 },
    pescoco: [[0, 1.28, -0.62], [0, 1.72, -1.0], 0.15],
    cabeca: { onde: [0, 1.7, -1.15], raio: 0.12, escala: [0.8, 1, 2.1] },
    orelhas: [0.06, 1.88, -1.0, 0.045],
    pata: 0.06,
    rabo: [[0, 1.3, 0.82], [0, 0.7, 1.0], 0.05],
    crina: '#3a2415',
  },
  vaca: {
    cor: '#8a5a38',
    corpo: { raio: 0.36, comprimento: 1.2, altura: 0.98, achatado: 0.9 },
    pescoco: [[0, 1.12, -0.7], [0, 1.24, -0.98], 0.18],
    cabeca: { onde: [0, 1.2, -1.15], raio: 0.14, escala: [0.9, 1, 1.6] },
    orelhas: [0.17, 1.27, -1.05, 0.06],
    pata: 0.07,
    rabo: [[0, 1.2, 0.92], [0, 0.55, 0.98], 0.022],
    chifres: true,
  },
  cachorro: {
    cor: '#a47c48',
    corpo: { raio: 0.115, comprimento: 0.42, altura: 0.42, achatado: 0.9 },
    pescoco: [[0, 0.48, -0.24], [0, 0.58, -0.34], 0.065],
    cabeca: { onde: [0, 0.6, -0.39], raio: 0.075, escala: [0.9, 0.9, 1] },
    focinho: { onde: [0, 0.57, -0.48], raio: 0.038, escala: [1, 0.85, 1.6] },
    orelhas: [0.055, 0.65, -0.37, 0.03],
    pata: 0.028,
    rabo: [[0, 0.48, 0.3], [0, 0.6, 0.46], 0.018],
  },
  gato: {
    cor: '#77797c',
    corpo: { raio: 0.07, comprimento: 0.25, altura: 0.2, achatado: 0.9 },
    pescoco: [[0, 0.23, -0.14], [0, 0.28, -0.2], 0.045],
    cabeca: { onde: [0, 0.29, -0.23], raio: 0.052, escala: [1, 0.9, 0.9] },
    orelhas: [0.03, 0.34, -0.22, 0.016],
    pata: 0.018,
    rabo: [[0, 0.24, 0.18], [0, 0.32, 0.4], 0.013],
  },
};

/** Null quando o símbolo não é de animal. */
export function animal(id: string): Object3D | null {
  const [, qual = '', lado = ''] = /^(cavalo|vaca|cachorro|gato)(?:-lado-(direito|esquerdo))?$/.exec(id) ?? [];
  const b = BICHOS[qual];
  if (!b) return null;
  const { cor, corpo } = b;
  const meio = corpo.comprimento / 2;
  const tronco = cano([0, corpo.altura, -meio], [0, corpo.altura, meio], corpo.raio, cor);
  tronco.scale.x = corpo.achatado;
  const g = juntar(
    tronco,
    cano(b.pescoco[0], b.pescoco[1], b.pescoco[2], cor, b.pescoco[2] * 0.75),
    bola(b.cabeca.raio, cor, b.cabeca.onde, b.cabeca.escala),
    cano(b.rabo[0], b.rabo[1], b.rabo[2], b.crina ?? cor, b.rabo[2] * 0.7),
  );
  if (b.focinho) g.add(bola(b.focinho.raio, cor, b.focinho.onde, b.focinho.escala));
  const [ox, oy, oz, or] = b.orelhas;
  for (const s of [-1, 1]) {
    g.add(bola(or, cor, [s * ox, oy, oz], [0.5, 1.3, 0.6]));
    if (b.chifres) g.add(cano([s * 0.08, 1.33, -1.07], [s * 0.2, 1.47, -1.1], 0.022, '#e4dccb', 0.01));
    for (const z of [-meio * 0.88, meio * 0.92]) {
      const x = s * corpo.raio * 0.5;
      g.add(cano([x, corpo.altura - corpo.raio * 0.4, z], [x, corpo.altura * 0.45, z + 0.02], b.pata * 1.35, cor, b.pata), cano([x, corpo.altura * 0.45, z + 0.02], [x, b.pata * 0.9, z], b.pata, cor, b.pata * 0.9));
    }
  }
  if (b.crina) g.add(cano([0, b.pescoco[0][1] + 0.2, b.pescoco[0][2] + 0.06], [0, b.pescoco[1][1] + 0.12, b.pescoco[1][2] + 0.04], 0.04, b.crina));
  if (!lado) return g;
  // Deitado sobre um lado, com as patas para o outro.
  const s = lado === 'direito' ? 1 : -1;
  g.rotation.z = (-s * Math.PI) / 2;
  g.position.set((-s * corpo.altura) * 0.72, corpo.raio * corpo.achatado, 0);
  return juntar(g);
}
