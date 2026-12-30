// Veículos em volume, montados com os próprios desenhos da biblioteca: a silhueta de lado dá a altura em cada ponto,
// a de cima dá a largura, e os dois desenhos vestem a peça.
import { CircleGeometry, Group, type MeshLambertMaterial, type Object3D, Shape, ShapeGeometry } from 'three';
import { acharSimbolo, arteDoSimbolo } from '../biblioteca/biblioteca.ts';
import { COR_DO_OBJETO } from '../desenho/cores.ts';
import { LATARIA } from '../desenho/simbolos.ts';
import type { CorDeObjeto } from '../dominio/tipos.ts';
import type { VeiculoNoCroqui } from '../dominio/volumes.ts';
import { pessoaSentada } from './corpos.ts';
import { corEm, figura, silhueta, textura } from './figura.ts';
import { aro, bola, caixa, cano, cilindro, estampa, juntar, malha, type P3, peca, tinta } from './pecas.ts';

const FATIAS = 90;
const ESCURO = '#2b2e31';

/** Onde a lateral começa a se inclinar para dentro, em relação à altura, e quanto ela se inclina. */
const CARRO = { cintura: 0.6, caimento: 0.34, rodas: 0.21 };
const RETO = { cintura: 1, caimento: 0, rodas: 0.3 };
const FORMA: Record<string, typeof CARRO> = {
  carro: CARRO,
  hatch: CARRO,
  suv: { ...CARRO, caimento: 0.24 },
  picape: { ...CARRO, caimento: 0.28 },
  viatura: { ...CARRO, caimento: 0.22 },
  ambulancia: { cintura: 0.55, caimento: 0.09, rodas: 0.24 },
  caminhao: RETO,
  carreta: RETO,
  onibus: { cintura: 0.5, caimento: 0.05, rodas: 0.3 },
};
/** Vista de frente e de trás emprestada de um veículo parecido. */
const FRENTE: Record<string, string> = { caminhao: 'caminhao', carreta: 'caminhao', onibus: 'onibus' };

interface Corpo {
  desenho: Object3D;
  /** Metade da largura, sem os retrovisores, e altura: servem para deitar o veículo. */
  meiaLargura: number;
  altura: number;
}

/** Preenche as fatias sem valor com as vizinhas. */
function completar(lista: (number | null)[]): number[] {
  const cheias = lista.flatMap((v, i) => (v === null ? [] : [i]));
  return lista.map((v, i) => {
    if (v !== null) return v;
    const antes = cheias.filter((j) => j < i).at(-1);
    const depois = cheias.find((j) => j > i);
    if (antes === undefined || depois === undefined) return lista[antes ?? depois ?? 0] ?? 0;
    return lista[antes]! + ((lista[depois]! - lista[antes]!) * (i - antes)) / (depois - antes);
  });
}

function mediana(lista: readonly number[], raio: number): number[] {
  return lista.map((_, i) => {
    const perto = lista.slice(Math.max(0, i - raio), i + raio + 1).sort((a, b) => a - b);
    return perto[Math.floor(perto.length / 2)]!;
  });
}

/** Rodas do desenho de lado: círculos escuros. Medidas em relação à largura e à altura do desenho. */
function rodasDoDesenho(id: string): { x: number; y: number; r: number }[] {
  const arte = arteDoSimbolo(id);
  if (arte?.tipo !== 'tracos') return [];
  const { desenho } = arte;
  return desenho.tracos.flatMap((t) => {
    const m = /^M(\S+) (\S+)a(\S+) (\S+) 0 1 0/.exec(t.d);
    if (!m || t.fundo !== '#33383d') return [];
    const [x, y, r] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return [{ x: (x + r - desenho.x) / desenho.largura, y: (y - desenho.y) / desenho.altura, r: r / desenho.largura }];
  });
}

/** Um corte do veículo, de lado a lado: meia largura, base, topo, cintura e meia largura do teto. */
interface Fatia {
  z: number;
  w: number;
  b: number;
  t: number;
  c: number;
  dentro: number;
}

/** Separa o veículo onde a altura muda de repente. */
function separarDegraus(corte: readonly Fatia[]): Fatia[][] {
  const partes: Fatia[][] = [[corte[0]!]];
  for (let i = 1; i < corte.length; i++) {
    const [a, b] = [corte[i - 1]!, corte[i]!];
    if (Math.abs(a.t - b.t) > 0.32) {
      const z = (a.z + b.z) / 2;
      partes.at(-1)!.push({ ...a, z });
      partes.push([{ ...b, z }]);
    }
    partes.at(-1)!.push(b);
  }
  return partes;
}

/** Face da frente ou de trás de um corte. O desenho tem `alto` metros de altura. */
function tampa({ z, w, b, t, c, dentro }: Fatia, deFrente: boolean, material: MeshLambertMaterial, alto: number): Object3D {
  const contorno = new Shape();
  contorno.moveTo(-w, b);
  contorno.lineTo(w, b);
  contorno.lineTo(w, c);
  contorno.lineTo(dentro, t);
  contorno.lineTo(-dentro, t);
  contorno.lineTo(-w, c);
  const geo = new ShapeGeometry(contorno);
  const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
  for (let j = 0; j < pos.count; j++) uv.setXY(j, (pos.getX(j) / w) * 0.45 + 0.5, pos.getY(j) / alto);
  const m = peca(geo, material, [0, 0, z]);
  if (deFrente) m.rotation.y = Math.PI;
  return m;
}

function carroceria(familia: string, cor: CorDeObjeto | undefined): Corpo | null {
  const lataria = cor ? COR_DO_OBJETO[cor] : LATARIA;
  const lados = ['esquerda', 'direita'].map((l) => `${familia}-lateral-${l}`);
  const recorte = figura(lados[0]!, { cor });
  const vestidas = lados.map((id) => figura(id, { cor }, lataria, 1024));
  const deCima = figura(`${familia}-superior`, { cor }, undefined, 1024);
  const teto = figura(`${familia}-superior`, { cor }, lataria, 1024);
  if (!recorte || !vestidas[0] || !vestidas[1] || !deCima || !teto) return null;
  const { cintura, caimento, rodas: larguraDaRoda } = FORMA[familia]!;
  const [L, H, W] = [recorte.largura, recorte.altura, deCima.largura];

  const rodas = rodasDoDesenho(lados[0]!);
  const perfil = silhueta(recorte.tela, FATIAS, 'coluna');
  const topo = completar(perfil.map((p) => p && (1 - p[0]) * H));
  const naRoda = (i: number) => rodas.some((r) => Math.abs((i + 0.5) / FATIAS - r.x) < r.r * 1.3);
  const base = completar(perfil.map((p, i) => (p && !naRoda(i) ? (1 - p[1]) * H : null)));
  // Os retrovisores são duas pontas finas para fora: a mediana passa por cima delas.
  const meia = mediana(completar(silhueta(deCima.tela, FATIAS, 'linha').map((p) => p && ((p[1] - p[0]) / 2) * W)), 7);

  // Cabine de caminhão e ônibus: a frente é reta, para receber a vista de frente inteira.
  if (FRENTE[familia]) {
    const teto = Math.max(...topo.slice(0, 12));
    for (let i = 0; topo[i]! < teto * 0.96; i++) topo[i] = teto;
  }

  const corte: Fatia[] = Array.from({ length: FATIAS }, (_, i) => {
    const z = ((i + 0.5) / FATIAS - 0.5) * L;
    const [w, b, t] = [meia[i]!, base[i]!, topo[i]!];
    const c = Math.max(b, Math.min(t, cintura * H));
    return { z, w, b, t, c, dentro: Math.max(w * 0.55, w - caimento * (t - c)) };
  });
  const mapas = { esquerda: estampa(textura(vestidas[0].tela)), direita: estampa(textura(vestidas[1].tela)), teto: estampa(textura(teto.tela)) };
  const g = new Group();
  const partes = separarDegraus(corte);
  for (const parte of partes) {
    const doLado = (s: -1 | 1): P3[][] => parte.map(({ z, w, b, t, c, dentro }) => [[s * w * 0.97, b, z], [s * w, (b + c) / 2, z], [s * w, c, z], [s * dentro, t, z]]);
    g.add(peca(malha(doLado(-1), ([, y, z]) => [z / L + 0.5, y / H], true), mapas.esquerda));
    g.add(peca(malha(doLado(1), ([, y, z]) => [0.5 - z / L, y / H]), mapas.direita));
    const emCima = parte.map(({ z, t, dentro }): P3[] => [-1, -0.9, -0.45, 0, 0.45, 0.9, 1].map((f) => [f * dentro, t + 0.035 * (1 - f * f) * (caimento ? 1 : 0), z]));
    g.add(peca(malha(emCima, ([x, , z]) => [x / W + 0.5, 0.5 - z / L], true), mapas.teto));
    g.add(peca(malha(parte.map(({ z, w, b }): P3[] => [[-w * 0.97, b, z], [w * 0.97, b, z]]), () => [0, 0]), tinta(ESCURO)));
  }
  // Nos degraus, como entre a cabine e o baú, a face da parte mais alta fica à vista.
  for (let i = 0; i + 1 < partes.length; i++) {
    const [antes, depois] = [partes[i]!.at(-1)!, partes[i + 1]![0]!];
    const alta = antes.t > depois.t ? antes : depois;
    const cor3 = corEm(recorte.tela, alta.z / L + 0.5 + (alta === depois ? 0.012 : -0.012), 1 - (alta.b + (alta.t - alta.b) * 0.6) / H, lataria);
    g.add(tampa(alta, alta === depois, tinta(cor3), H));
  }
  for (const deFrente of [true, false]) {
    const fatia = deFrente ? corte[0]! : corte.at(-1)!;
    const bau = !deFrente && (familia === 'caminhao' || familia === 'carreta');
    const vista = figura(`${FRENTE[familia] ?? 'carro'}-${deFrente ? 'frente' : 'traseira'}`, { cor }, bau ? corEm(recorte.tela, 0.97, 0.4, lataria) : lataria);
    // Nos veículos baixos a ponta é só o para-choque: aproveita a parte de baixo do desenho de frente.
    g.add(tampa(fatia, deFrente, vista ? estampa(textura(vista.tela)) : tinta(lataria), FRENTE[familia] ? H : 1.49));
  }

  for (const r of rodas) {
    const raio = r.r * L;
    const [z, y] = [(r.x - 0.5) * L, (1 - r.y) * H];
    const w = corte[Math.min(FATIAS - 1, Math.floor(r.x * FATIAS))]!.w;
    for (const s of [-1, 1]) {
      const x = s * (w - larguraDaRoda / 2 + 0.02);
      const pneu = cilindro(raio, larguraDaRoda, '#26292c');
      pneu.rotation.z = Math.PI / 2;
      pneu.position.set(x, y, z);
      const calota = peca(new CircleGeometry(raio * 0.62, 24), tinta('#b9bfc3'), [x + s * (larguraDaRoda / 2 + 0.004), y, z]);
      calota.rotation.y = (s * Math.PI) / 2;
      const cubo = peca(new CircleGeometry(raio * 0.2, 16), tinta('#6d7478'), [x + s * (larguraDaRoda / 2 + 0.008), y, z]);
      cubo.rotation.y = (s * Math.PI) / 2;
      g.add(pneu, calota, cubo);
    }
  }
  return { desenho: g, meiaLargura: Math.max(...meia), altura: H };
}

function moto(cor: CorDeObjeto | undefined, ocupantes: number): Corpo {
  const c = cor ? COR_DO_OBJETO[cor] : '#8d959a';
  const metal = '#8b9195';
  const g = juntar(
    aro(0.31, 0.06, [0, 0.31, -0.69]),
    aro(0.31, 0.065, [0, 0.31, 0.68]),
    caixa(0.26, 0.3, 0.42, '#5c6266', [0, 0.3, 0]),
    bola(0.2, c, [0, 0.8, -0.16], [0.75, 0.62, 1.35]),
    bola(0.17, '#26292c', [0, 0.79, 0.34], [0.8, 0.38, 2.2]),
    caixa(0.2, 0.14, 0.34, c, [0, 0.62, 0.52]),
    caixa(0.1, 0.05, 0.1, '#b3261e', [0, 0.72, 0.86]),
    bola(0.1, '#e9edef', [0, 0.86, -0.62], [1, 1, 0.7]),
    cano([0.14, 0.32, 0.05], [0.16, 0.36, 0.86], 0.045, metal),
    cano([0, 0.7, 0.1], [0, 0.35, 0.62], 0.03, ESCURO),
  );
  for (const s of [-1, 1]) {
    g.add(cano([s * 0.09, 0.31, -0.69], [s * 0.09, 0.95, -0.44], 0.025, metal));
    g.add(cano([s * 0.05, 0.97, -0.44], [s * 0.34, 1.0, -0.3], 0.018, ESCURO));
    g.add(cano([s * 0.3, 1.0, -0.33], [s * 0.33, 1.13, -0.35], 0.008, ESCURO), bola(0.05, ESCURO, [s * 0.34, 1.15, -0.35], [1.2, 0.8, 0.3]));
  }
  for (let i = 0; i < ocupantes; i++) g.add(pessoaSentada({ quadril: [0, 0.88, 0.18 + i * 0.34], maos: i === 0 ? [0.32, 1.0, -0.3] : [0.16, 0.98, 0.12], pes: [0.2, 0.32, 0.12 + i * 0.3], capacete: true }));
  return { desenho: g, meiaLargura: 0.3, altura: 1.16 };
}

function bicicleta(cor: CorDeObjeto | undefined, ocupantes: number): Corpo {
  const c = cor ? COR_DO_OBJETO[cor] : '#6f7a80';
  const [eixoT, eixoF, movimento, selim, guidao]: P3[] = [[0, 0.33, 0.53], [0, 0.33, -0.53], [0, 0.3, 0.1], [0, 0.84, 0.24], [0, 0.88, -0.36]];
  const g = juntar(
    aro(0.33, 0.02, eixoF),
    aro(0.33, 0.02, eixoT),
    cano(movimento, selim, 0.017, c),
    cano(movimento, guidao, 0.019, c),
    cano(selim, guidao, 0.017, c),
    cano(movimento, eixoT, 0.011, c),
    cano(selim, eixoT, 0.011, c),
    cano(eixoF, [0, 1.0, -0.4], 0.014, c),
    bola(0.1, '#26292c', [0, 0.93, 0.27], [0.75, 0.35, 1.4]),
    cano([-0.28, 1.02, -0.36], [0.28, 1.02, -0.36], 0.014, ESCURO),
    cano([-0.1, 0.2, 0.02], [0.1, 0.4, 0.18], 0.012, '#8b9195'),
  );
  for (let i = 0; i < ocupantes; i++) g.add(pessoaSentada({ quadril: [0, 0.98, 0.26 + i * 0.32], maos: i === 0 ? [0.26, 1.03, -0.35] : [0.16, 1.0, 0.2], pes: [0.13, 0.24, i === 0 ? 0.08 : 0.5], capacete: false }));
  return { desenho: g, meiaLargura: 0.26, altura: 1.04 };
}

/** Cavalo mecânico sem o reboque, e reboque sem o cavalo: não têm desenho de lado próprio. */
function pesado(id: string, cor: CorDeObjeto | undefined): Object3D | null {
  const s = acharSimbolo(id);
  const f = figura(id, { cor }, cor ? COR_DO_OBJETO[cor] : LATARIA, 1024);
  if (!s || !f) return null;
  const [l, p] = [s.largura, s.altura];
  const g = new Group();
  const rodas = (zs: readonly number[]) => {
    for (const z of zs) {
      for (const lado of [-1, 1]) {
        const r = cilindro(0.48, 0.3, '#26292c');
        r.rotation.z = Math.PI / 2;
        r.position.set(lado * 1.05, 0.48, z);
        g.add(r);
      }
    }
  };
  const cobrir = (de: number, ate: number, base: number, topo: number, largura: number, lado: string) => {
    const mapa = textura(f.tela);
    mapa.repeat.set(largura / l, (ate - de) / p);
    mapa.offset.set((1 - largura / l) / 2, 1 - (ate + p / 2) / p);
    const lisa = tinta(lado);
    g.add(caixa(largura, topo - base, ate - de, [lisa, lisa, estampa(mapa), lisa, lisa, lisa], [0, base, (de + ate) / 2]));
  };
  if (id === 'cavalo-mecanico') {
    const cabine = cor ? COR_DO_OBJETO[cor] : LATARIA;
    cobrir(-p / 2, -p / 2 + 2.3, 0.55, 3.4, 2.5, cabine);
    g.add(caixa(2.1, 0.85, 0.02, '#46555f', [0, 1.95, -p / 2 - 0.012]));
    for (const s2 of [-1, 1]) g.add(caixa(0.02, 0.8, 1, '#46555f', [s2 * 1.255, 1.95, -p / 2 + 1]), caixa(0.34, 0.2, 0.03, '#eef4f7', [s2 * 0.95, 0.85, -p / 2 - 0.02]));
    g.add(caixa(1, 0.3, p - 2.3, ESCURO, [0, 0.75, -p / 2 + 2.3 + (p - 2.3) / 2]), cilindro(0.5, 0.12, '#5c6266', [0, 1.05, p / 2 - 1.5]));
    rodas([-p / 2 + 1.15, p / 2 - 2.1, p / 2 - 0.9]);
  } else {
    cobrir(-p / 2, p / 2, 1.15, 3.8, 2.6, '#eceeef');
    g.add(caixa(1, 0.25, p - 0.4, ESCURO, [0, 0.9, 0]), caixa(0.12, 0.9, 0.12, '#5c6266', [-0.8, 0, -p / 2 + 2.6]), caixa(0.12, 0.9, 0.12, '#5c6266', [0.8, 0, -p / 2 + 2.6]));
    rodas([p / 2 - 3.6, p / 2 - 2.4, p / 2 - 1.2]);
  }
  return g;
}

export function veiculo(id: string, info: VeiculoNoCroqui | null, cor: CorDeObjeto | undefined): Object3D | null {
  if (!info) return id === 'cavalo-mecanico' || id === 'semirreboque' ? pesado(id, cor) : null;
  const { familia, posicao, ocupantes } = info;
  const corpo = familia === 'moto' ? moto(cor, ocupantes) : familia === 'bicicleta' ? bicicleta(cor, ocupantes) : carroceria(familia, cor);
  if (!corpo || posicao === 'em-pe') return corpo?.desenho ?? null;
  const { desenho, meiaLargura, altura } = corpo;
  const g = juntar(desenho);
  if (posicao === 'capotado') {
    desenho.rotation.z = Math.PI;
    desenho.position.y = altura;
  } else {
    const s = posicao === 'lado-direito' ? 1 : -1;
    desenho.rotation.z = (-s * Math.PI) / 2;
    desenho.position.set((-s * altura) / 2, meiaLargura, 0);
  }
  return g;
}
