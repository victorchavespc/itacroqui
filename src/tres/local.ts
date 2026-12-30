// O que é do local: paredes, muros, sinalização, árvores e móveis.
import { DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, MeshLambertMaterial, type Object3D, PlaneGeometry, Shape } from 'three';
import { acharSimbolo } from '../biblioteca/biblioteca.ts';
import type { Aparencia } from '../desenho/simbolos.ts';
import { distancia, type Ponto, soma, vezes } from '../dominio/geometria.ts';
import { aoLongo, caminhoDaLinha } from '../dominio/linhas.ts';
import { corpoDaParede, paraFora, quinas, sentido, voltaFechada } from '../dominio/paredes.ts';
import type { Abertura, Linha, Parede } from '../dominio/tipos.ts';
import { ALTURA_DA_LINHA, trechosDaParede } from '../dominio/volumes.ts';
import { corEm, figura, textura } from './figura.ts';
import { bola, caixa, cano, cilindro, estampa, juntar, type P3, peca, tinta } from './pecas.ts';

const PAREDE = '#dcd6cb';
const TOPO = '#8c857a';
const PISO = '#eae5db';

/** Bloco em pé com a base num polígono da folha. */
function bloco(pontos: readonly Ponto[], base: number, topo: number, cor = PAREDE, corDeCima = TOPO): Object3D {
  const f = new Shape();
  // A forma nasce deitada para trás: y da folha entra trocado.
  pontos.forEach((p, i) => (i === 0 ? f.moveTo(p.x, -p.y) : f.lineTo(p.x, -p.y)));
  f.closePath();
  const m = peca(new ExtrudeGeometry(f, { depth: topo - base, bevelEnabled: false }), [tinta(corDeCima), tinta(cor)]);
  m.rotation.x = -Math.PI / 2;
  m.position.y = base;
  return m;
}

export function paredes(lista: readonly Parede[], aberturas: readonly Abertura[], altura: number): Object3D {
  const g = new Group();
  const vidro = new MeshLambertMaterial({ color: '#a9cbd9', transparent: true, opacity: 0.45, side: DoubleSide });
  for (const w of lista) {
    const [u, fora] = [sentido(w), vezes(paraFora(w), w.espessura)];
    for (const t of trechosDaParede(w, aberturas, altura)) {
      const [a, b] = [soma(w.a, vezes(u, t.de)), soma(w.a, vezes(u, t.ate))];
      const inteira = t.ate - t.de >= distancia(w.a, w.b) - 1e-6;
      g.add(bloco(inteira ? corpoDaParede(w) : [a, b, soma(b, fora), soma(a, fora)], t.base, t.topo));
    }
    for (const x of aberturas) {
      if (x.parede !== w.id || (x.simbolo !== 'janela' && x.simbolo !== 'basculante')) continue;
      const base = x.simbolo === 'janela' ? 1.1 : 1.6;
      const topo = Math.min(2.1, altura);
      if (topo - base < 0.05) continue;
      const centro = soma(soma(w.a, vezes(u, x.posicao)), vezes(fora, 0.5));
      const folha = peca(new PlaneGeometry(x.largura, topo - base), vidro, [centro.x, (base + topo) / 2, centro.y]);
      folha.rotation.y = -Math.atan2(u.y, u.x);
      folha.castShadow = false;
      g.add(folha);
    }
  }
  for (const q of quinas(lista)) g.add(bloco(q, 0, altura));
  // Piso claro dentro dos cômodos fechados, rente ao chão e por baixo do que está desenhado nele.
  const feitas = new Set<string>();
  for (const w of lista) {
    if (feitas.has(w.id)) continue;
    const volta = voltaFechada(lista, w.id);
    volta?.ids.forEach((id) => feitas.add(id));
    if (!volta) continue;
    const piso = bloco(volta.cantos, -0.02, -0.012, PISO, PISO);
    piso.castShadow = false;
    g.add(piso);
  }
  return g;
}

/** Muro, cerca ou defensa ao longo da linha. Null para o que fica rente ao piso. */
export function barreira(e: Linha): Object3D | null {
  const altura = ALTURA_DA_LINHA[e.estilo];
  if (!altura) return null;
  const caminho = caminhoDaLinha(e);
  const g = new Group();
  const trechos = caminho.slice(1).map((b, i) => [caminho[i]!, b] as const);
  const emPe = ({ x, y }: Ponto, alto: number): P3 => [x, alto, y];
  if (e.estilo === 'muro') {
    for (const [a, b] of trechos) {
      const d = distancia(a, b);
      if (d < 1e-3) continue;
      const m = caixa(d + 0.12, altura, 0.15, '#cfc8bb', [(a.x + b.x) / 2, 0, (a.y + b.y) / 2]);
      m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      const capa = caixa(d + 0.16, 0.05, 0.21, '#a79f91', [(a.x + b.x) / 2, altura, (a.y + b.y) / 2]);
      capa.rotation.y = m.rotation.y;
      g.add(m, capa);
    }
    return g;
  }
  const postes = [{ ponto: caminho[0]!, direcao: { x: 1, y: 0 } }, ...aoLongo(caminho, e.estilo === 'cerca' ? 2.2 : 2), { ponto: caminho.at(-1)!, direcao: { x: 1, y: 0 } }];
  if (e.estilo === 'cerca') {
    for (const { ponto } of postes) g.add(cilindro(0.055, altura, '#7b5b3e', emPe(ponto, 0), 0.05, 8));
    for (const alto of [0.35, 0.65, 0.95, 1.25]) for (const [a, b] of trechos) if (distancia(a, b) > 1e-3) g.add(cano(emPe(a, alto), emPe(b, alto), 0.008, '#6d7478'));
    return g;
  }
  for (const { ponto } of postes) g.add(caixa(0.1, altura - 0.05, 0.1, '#7f878b', emPe(ponto, 0)));
  for (const alto of [0.52, 0.68]) for (const [a, b] of trechos) if (distancia(a, b) > 1e-3) g.add(cano(emPe(a, alto), emPe(b, alto), 0.075, '#b4bcc0'));
  return g;
}

/** Chapa com o desenho da placa, de frente para baixo da folha, como se lê no croqui. */
function placa(id: string, aparencia: Aparencia, l: number, h: number, alturaDoPe: number, largura = 0.06): Object3D | null {
  const f = figura(id, aparencia, undefined, 384);
  if (!f) return null;
  const frente = peca(new PlaneGeometry(l, h), estampa(textura(f.tela), true), [0, alturaDoPe + h / 2, largura / 2 + 0.012]);
  return juntar(cilindro(largura / 2, alturaDoPe + h * 0.8, '#8b9195', [0, 0, 0], undefined, 12), frente);
}

function arvore(l: number): Object3D {
  const g = juntar(cilindro(l * 0.055, l * 0.62, '#6b4a2f', [0, 0, 0], l * 0.035, 10));
  const copas: readonly (readonly [number, number, number, number])[] = [[0, 0.95, 0, 0.36], [0.24, 0.78, 0.1, 0.25], [-0.22, 0.8, -0.12, 0.26], [0.04, 0.74, -0.25, 0.23], [-0.08, 0.76, 0.25, 0.24], [0.1, 1.16, -0.04, 0.24]];
  copas.forEach(([x, y, z, r], i) => {
    const m = peca(new IcosahedronGeometry(r * l, 2), tinta(['#6f9a55', '#64904c', '#7aa65f'][i % 3]!), [x * l, y * l, z * l]);
    g.add(m);
  });
  return g;
}

/** Altura dos móveis e objetos, em metros. O que não está aqui fica desenhado no piso. */
const ALTURAS: Record<string, number> = {
  'cama-de-casal': 0.55, 'cama-de-solteiro': 0.55, berco: 0.95, 'guarda-roupa': 2.1, 'criado-mudo': 0.55, comoda: 0.85, escrivaninha: 0.75,
  'sofa-de-2-lugares': 0.7, 'sofa-de-3-lugares': 0.7, poltrona: 0.75, 'rack-com-tv': 0.5, televisao: 0.7, 'mesa-de-centro': 0.4, 'mesa-com-4-cadeiras': 0.75, 'mesa-redonda': 0.75, cadeira: 0.45, estante: 1.8,
  geladeira: 1.75, fogao: 0.88, 'pia-de-cozinha': 0.88, bancada: 0.9, mesa: 0.75, armario: 2, 'botijao-de-gas': 0.48,
  'vaso-sanitario': 0.42, lavatorio: 0.82, banheira: 0.55, 'maquina-de-lavar': 0.95, tanque: 0.85, pilar: 2.7, tambor: 0.88, 'vaso-de-planta': 0.45, rede: 0.6,
  canteiro: 0.15, edificacao: 3.2, lombada: 0.09, capacete: 0.26,
};
const REDONDOS = new Set(['botijao-de-gas', 'tambor', 'vaso-de-planta', 'capacete']);

/** Peça com o desenho de cima por cima e a cor dele dos lados. */
function movel(id: string, aparencia: Aparencia, l: number, p: number, h: number): Object3D | null {
  const lisa = figura(id, aparencia, undefined, 128);
  if (!lisa) return null;
  const lado = id === 'edificacao' ? '#ddd3c2' : corEm(lisa.tela, 0.5, 0.12, '#d9d2c4');
  const f = figura(id, aparencia, lado, 512)!;
  const cima = estampa(textura(f.tela));
  if (REDONDOS.has(id)) {
    const c = cilindro(l / 2, h, [tinta(lado), cima, tinta(lado)], [0, 0, 0], undefined, 28);
    // A tampa do cilindro nasce com a figura de lado.
    c.rotation.y = Math.PI / 2;
    c.scale.set(p / l, 1, 1);
    if (id === 'vaso-de-planta') return juntar(c, bola(l * 0.55, '#6f9a55', [0, h + l * 0.4, 0], [1, 1.1, 1]));
    return c;
  }
  const g = juntar(caixa(l, h, p, [tinta(lado), tinta(lado), cima, tinta(lado), tinta(lado), tinta(lado)]));
  // Só na edificação há o que marcar: uma faixa no alto separa a laje da parede.
  if (id === 'edificacao') g.add(caixa(l + 0.3, 0.12, p + 0.3, '#a79f91', [0, h - 0.17, 0]));
  return g;
}

/** Null quando o símbolo fica desenhado no piso. */
export function objeto(id: string, aparencia: Aparencia, l: number, p: number): Object3D | null {
  if (id.startsWith('placa-de-veiculo')) return null;
  if (id.startsWith('placa-')) return placa(id, aparencia, l, p, 2.1);
  if (id.startsWith('semaforo')) return placa(id, aparencia, l, p, 2.4, 0.12);
  switch (id) {
    case 'arvore':
      return arvore(Math.min(l, p));
    case 'poste':
      return juntar(cilindro(0.16, 8.5, '#a9aaa6', [0, 0, 0], 0.1), caixa(1.8, 0.1, 0.1, '#7b5b3e', [0, 7.9, 0]));
    case 'cone':
      return juntar(caixa(0.4, 0.04, 0.4, '#3a3d40'), cilindro(0.15, 0.7, '#e9681f', [0, 0.04, 0], 0.03), cilindro(0.106, 0.13, '#f4f4f2', [0, 0.32, 0], 0.084));
    case 'defensa-metalica': {
      const g = juntar(cano([-l / 2, 0.52, 0], [l / 2, 0.52, 0], 0.075, '#b4bcc0'), cano([-l / 2, 0.68, 0], [l / 2, 0.68, 0], 0.075, '#b4bcc0'));
      for (let x = -l / 2 + 0.33; x < l / 2; x += 1.11) g.add(caixa(0.1, 0.7, 0.1, '#7f878b', [x, 0, 0.12]));
      return g;
    }
    case 'ponto-de-onibus': {
      const g = juntar(caixa(l, 0.1, p, '#4b83b5', [0, 2.4, 0]), caixa(l * 0.5, 0.06, 0.4, '#b98d5e', [0, 0.45, -p * 0.12]), caixa(l * 0.94, 1.7, 0.03, '#a9c4d0', [0, 0.4, -p / 2 + 0.12]));
      for (const x of [-l / 2 + 0.12, l / 2 - 0.12]) for (const z of [-p / 2 + 0.12, p / 2 - 0.12]) g.add(cilindro(0.045, 2.4, '#7f878b', [x, 0, z]));
      for (const x of [-l * 0.2, l * 0.2]) g.add(caixa(0.06, 0.45, 0.3, '#7f878b', [x, 0, -p * 0.12]));
      return g;
    }
  }
  const h = ALTURAS[id];
  return h && acharSimbolo(id) ? movel(id, aparencia, l, p, h) : null;
}
