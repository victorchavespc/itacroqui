// Peças simples com que tudo na vista 3D é montado. Em metros: x para a direita, y para cima, z para baixo na folha.
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  Vector3,
} from 'three';

export type P3 = readonly [number, number, number];

const materiais = new Map<string, MeshLambertMaterial>();

/** Um material por cor, usado por todas as peças. */
export function tinta(cor: string): MeshLambertMaterial {
  let m = materiais.get(cor);
  if (!m) materiais.set(cor, (m = new MeshLambertMaterial({ color: cor })));
  return m;
}

export const estampa = (mapa: Texture, doisLados = false): MeshLambertMaterial => new MeshLambertMaterial({ map: mapa, ...(doisLados ? { side: DoubleSide, transparent: true, alphaTest: 0.35 } : {}) });

export function limparMateriais(): void {
  materiais.forEach((m) => m.dispose());
  materiais.clear();
}

export function peca(geometria: BufferGeometry, material: MeshLambertMaterial | MeshLambertMaterial[], [x, y, z]: P3 = [0, 0, 0]): Mesh {
  const m = new Mesh(geometria, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** `centro` é o do pé da caixa. */
export const caixa = (l: number, h: number, p: number, cor: string | MeshLambertMaterial[], [x, y, z]: P3 = [0, 0, 0]): Mesh =>
  peca(new BoxGeometry(l, h, p), typeof cor === 'string' ? tinta(cor) : cor, [x, y + h / 2, z]);

export const bola = (raio: number, cor: string, onde: P3, [ex, ey, ez]: P3 = [1, 1, 1]): Mesh => {
  const m = peca(new SphereGeometry(raio, 18, 12), tinta(cor), onde);
  m.scale.set(ex, ey, ez);
  return m;
};

/** Cano entre dois pontos, com as pontas arredondadas. */
export function cano(a: P3, b: P3, raio: number, cor: string, raioB = raio): Group {
  const g = new Group();
  const [va, vb] = [new Vector3(...a), new Vector3(...b)];
  const d = vb.clone().sub(va);
  const tubo = peca(new CylinderGeometry(raioB, raio, d.length(), 12), tinta(cor));
  tubo.position.copy(va).addScaledVector(d, 0.5);
  tubo.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  g.add(tubo, bola(raio, cor, a), bola(raioB, cor, b));
  return g;
}

export const cilindro = (raio: number, h: number, cor: string | MeshLambertMaterial[], [x, y, z]: P3 = [0, 0, 0], raioDeCima = raio, lados = 24): Mesh =>
  peca(new CylinderGeometry(raioDeCima, raio, h, lados), typeof cor === 'string' ? tinta(cor) : cor, [x, y + h / 2, z]);

/** Pneu fino, de moto ou bicicleta, com o eixo de lado a lado. */
export function aro(raio: number, grossura: number, onde: P3, corDoAro = '#9aa0a3'): Group {
  const g = new Group();
  const pneu = peca(new TorusGeometry(raio - grossura, grossura, 10, 32), tinta('#26292c'));
  pneu.rotation.y = Math.PI / 2;
  g.add(pneu);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 6;
    const [y, z] = [Math.cos(a) * (raio - grossura), Math.sin(a) * (raio - grossura)];
    g.add(cano([0, -y, -z], [0, y, z], 0.006, corDoAro));
  }
  g.add(cano([-0.05, 0, 0], [0.05, 0, 0], 0.03, corDoAro));
  g.position.set(...onde);
  return g;
}

/** Malha a partir de fileiras de pontos do mesmo tamanho, com a imagem encaixada por `uv`. */
export function malha(fileiras: readonly (readonly P3[])[], uv: (p: P3) => readonly [number, number], virar = false): BufferGeometry {
  const colunas = fileiras[0]!.length;
  const pontos = fileiras.flat();
  const faces: number[] = [];
  for (let i = 0; i + 1 < fileiras.length; i++) {
    for (let j = 0; j + 1 < colunas; j++) {
      const [a, b, c, d] = [i * colunas + j, i * colunas + j + 1, (i + 1) * colunas + j, (i + 1) * colunas + j + 1];
      if (virar) faces.push(a, c, b, b, c, d);
      else faces.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pontos.flat(), 3));
  g.setAttribute('uv', new Float32BufferAttribute(pontos.flatMap((p) => [...uv(p)]), 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function juntar(...partes: Object3D[]): Group {
  const g = new Group();
  g.add(...partes);
  return g;
}
