// Monta a cena a partir do croqui. O piso é o próprio desenho; o que tem altura vira peça.
import {
  Box3,
  BufferGeometry,
  type CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  PlaneGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { ambienteDe, fonte } from '../desenho/ambiente.ts';
import { AMARELO } from '../desenho/cores.ts';
import { desenharElementos } from '../desenho/elementos.ts';
import { LARGURA, Pincel } from '../desenho/pincel.ts';
import { caixaDoElemento } from '../dominio/caixas.ts';
import { tamanhoDesenhado } from '../dominio/papel.ts';
import { CAMADA_DO_TIPO, type Croqui, doTipo, type Elemento, type SimboloNoCroqui, type Vestigio } from '../dominio/tipos.ts';
import { ALTURA_DA_LINHA, ALTURA_DA_PAREDE, PAREDE_BAIXA, veiculoDoSimbolo } from '../dominio/volumes.ts';
import { animal, pessoa } from './corpos.ts';
import { textura } from './figura.ts';
import { barreira, objeto, paredes } from './local.ts';
import { limparMateriais } from './pecas.ts';
import { veiculo } from './veiculos.ts';

const CEU = '#dbe6ec';
const CHAO = '#cbcfc3';

export interface Ajustes {
  paredesInteiras: boolean;
  /** Números dos vestígios e etiquetas como V1. */
  nomes: boolean;
  /** Medidas, textos e norte, pintados no piso. */
  textos: boolean;
  sombras: boolean;
  /** De onde vem a luz, em graus a partir do alto da folha, no sentido do relógio. Não é a posição real do sol. */
  luz: number;
}

const AJUSTAVEIS = new Set(['cota', 'texto', 'norte', 'referencia']);

type Objeto = SimboloNoCroqui | (Vestigio & { simbolo: string });

/** Letreiro que olha sempre para quem vê, com o mesmo tamanho na tela a qualquer distância. */
function letreiro(texto: string, redondo: boolean): Sprite {
  const tela = document.createElement('canvas');
  const ctx = tela.getContext('2d')!;
  const h = 96;
  ctx.font = fonte(56, 700);
  tela.width = redondo ? Math.max(h, ctx.measureText(texto).width + 44) : ctx.measureText(texto).width + 40;
  tela.height = h;
  ctx.font = fonte(56, 700);
  ctx.lineWidth = 6;
  ctx.fillStyle = redondo ? AMARELO : '#fff';
  ctx.strokeStyle = '#15181b';
  const r = redondo ? h / 2 - 4 : 14;
  const [l, a] = [tela.width - 8, h - 8];
  ctx.beginPath();
  ctx.moveTo(4 + r, 4);
  ctx.arcTo(4 + l, 4, 4 + l, 4 + a, r);
  ctx.arcTo(4 + l, 4 + a, 4, 4 + a, r);
  ctx.arcTo(4, 4 + a, 4, 4, r);
  ctx.arcTo(4, 4, 4 + l, 4, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#15181b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, tela.width / 2, h / 2 + 4);
  const s = new Sprite(new SpriteMaterial({ map: textura(tela), sizeAttenuation: false, depthTest: false }));
  s.userData.proporcao = tela.width / tela.height;
  s.renderOrder = 10;
  return s;
}

export class Cena {
  readonly cena = new Scene();
  readonly croqui: Croqui;
  readonly centro: Vector3;
  /** Metade da diagonal da folha, em metros. */
  readonly raio: number;
  private readonly solidos = new Group();
  private readonly nomes = new Group();
  private readonly muros = new Group();
  private readonly sol = new DirectionalLight('#fff6e6', 2.1);
  private readonly piso: Mesh<PlaneGeometry, MeshLambertMaterial>;
  private readonly noPiso: Elemento[] = [];
  private readonly maiorTextura: number;
  private ajustes: Ajustes;

  constructor(croqui: Croqui, ajustes: Ajustes, maiorTextura: number) {
    this.croqui = croqui;
    this.ajustes = ajustes;
    this.maiorTextura = Math.min(4096, maiorTextura);
    const f = croqui.folha;
    this.centro = new Vector3(f.x + f.largura / 2, 0, f.y + f.altura / 2);
    this.raio = Math.hypot(f.largura, f.altura) / 2;

    this.cena.background = new Color(CEU);
    this.cena.fog = new Fog(CEU, this.raio * 6, this.raio * 16);
    this.cena.add(new HemisphereLight('#f4f8fb', '#a7a393', 1.9), this.sol, this.sol.target);
    const chao = new Mesh(new CircleGeometry(this.raio * 18, 48), new MeshLambertMaterial({ color: CHAO }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.set(this.centro.x, -0.03, this.centro.z);
    chao.receiveShadow = true;
    this.cena.add(chao);

    this.separar();
    this.piso = new Mesh(new PlaneGeometry(f.largura, f.altura), new MeshLambertMaterial({ transparent: true, map: this.desenharPiso() }));
    this.piso.rotation.x = -Math.PI / 2;
    this.piso.position.copy(this.centro);
    this.piso.receiveShadow = true;
    this.cena.add(this.piso, this.solidos, this.muros, this.nomes);
    this.erguerParedes();
    this.iluminar();
    this.nomes.visible = ajustes.nomes;
  }

  /** Extremos do que está desenhado, com altura e tudo: é o que a câmera precisa mostrar. Medidas e textos não contam. */
  extremos(): Vector3[] {
    const { croqui, solidos, muros } = this;
    const amb = ambienteDe(croqui);
    const caixas = [...solidos.children, ...(muros.children.length > 0 ? [muros] : [])].map((o) => new Box3().setFromObject(o));
    for (const e of this.noPiso) {
      const c = e.tipo === 'cota' || e.tipo === 'texto' || e.tipo === 'norte' || e.tipo === 'referencia' ? null : caixaDoElemento(croqui, e, amb);
      if (c) caixas.push(new Box3(new Vector3(c.x, 0, c.y), new Vector3(c.x + c.largura, 0, c.y + c.altura)));
    }
    if (caixas.length === 0) {
      const f = croqui.folha;
      caixas.push(new Box3(new Vector3(f.x, 0, f.y), new Vector3(f.x + f.largura, 0, f.y + f.altura)));
    }
    return caixas.flatMap(({ min, max }) => [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z)))));
  }

  /** O que tem altura vira peça; o resto continua desenhado no piso. */
  private separar(): void {
    const { croqui } = this;
    const amb = ambienteDe(croqui);
    for (const e of croqui.elementos) {
      if (!croqui.camadas[CAMADA_DO_TIPO[e.tipo]].visivel) continue;
      if (e.tipo === 'parede' || e.tipo === 'abertura') continue;
      if (e.tipo === 'linha' && ALTURA_DA_LINHA[e.estilo]) {
        const b = barreira(e);
        if (b) this.solidos.add(b);
        continue;
      }
      if (e.tipo !== 'simbolo' && e.tipo !== 'vestigio') {
        this.noPiso.push(e);
        continue;
      }
      const alto = e.simbolo === null ? null : this.erguer(e as Objeto, amb);
      if (e.simbolo !== null && alto === null) {
        // Sem número nem etiqueta: na vista 3D eles são letreiros em pé.
        const { id, grupo, travado, simbolo, x, y, giro, largura, altura, espelhar, cor, escrito } = e;
        this.noPiso.push({ id, grupo, travado, tipo: 'simbolo', simbolo, x, y, giro, largura, altura, espelhar, cor, escrito });
      }
      const texto = e.tipo === 'vestigio' ? String(e.numero) : e.etiqueta?.texto;
      if (!texto) continue;
      const nome = letreiro(texto, e.tipo === 'vestigio');
      nome.position.set(e.x, (alto ?? 0) + 0.25 + this.raio * 0.012, e.y);
      this.nomes.add(nome);
    }
  }

  /** Devolve a altura da peça, ou null quando o símbolo fica no piso. */
  private erguer(e: Objeto, amb: ReturnType<typeof ambienteDe>): number | null {
    const { largura, altura } = tamanhoDesenhado(e, amb);
    const info = veiculoDoSimbolo(e.simbolo);
    const aparencia = { cor: e.cor, escrito: e.escrito };
    const daBiblioteca = amb.simbolo(e.simbolo) as { largura?: number; altura?: number } | undefined;
    const doVeiculo = veiculo(e.simbolo, info, e.cor) ?? pessoa(e.simbolo) ?? animal(e.simbolo);
    const peca = doVeiculo ?? objeto(e.simbolo, aparencia, largura, altura);
    if (!peca) return null;
    const g = new Group();
    g.add(peca);
    // Os bonecos e veículos nascem no tamanho da biblioteca e acompanham o que o Perito digitou.
    const [sx, sz] = doVeiculo ? [largura / (daBiblioteca?.largura ?? largura), altura / (daBiblioteca?.altura ?? altura)] : [1, 1];
    g.scale.set(sx * (e.espelhar ? -1 : 1), Math.sqrt(sx * sz), sz);
    g.rotation.y = (-e.giro * Math.PI) / 180;
    g.position.set(e.x, 0, e.y);
    this.solidos.add(g);
    return alturaDe(g);
  }

  private desenharPiso(): CanvasTexture {
    const { folha } = this.croqui;
    const lado = Math.max(folha.largura, folha.altura);
    const tela = document.createElement('canvas');
    tela.width = Math.round((this.maiorTextura * folha.largura) / lado);
    tela.height = Math.round((this.maiorTextura * folha.altura) / lado);
    const ctx = tela.getContext('2d')!;
    ctx.scale(tela.width / LARGURA, tela.width / LARGURA);
    const croqui: Croqui = {
      ...this.croqui,
      saida: { ...this.croqui.saida, grade: false },
      elementos: this.ajustes.textos ? this.noPiso : this.noPiso.filter((e) => !AJUSTAVEIS.has(e.tipo)).map((e) => (e.tipo === 'via' ? { ...e, mostrarMedidas: false } : e)),
    };
    desenharElementos(new Pincel(ctx, folha, ambienteDe(this.croqui), { estilo: 'realista' }), croqui);
    const t = textura(tela);
    t.anisotropy = 16;
    return t;
  }

  private erguerParedes(): void {
    const lista = this.croqui.camadas.paredes.visivel ? doTipo(this.croqui.elementos, 'parede') : [];
    limpar(this.muros);
    this.muros.clear();
    if (lista.length > 0) this.muros.add(paredes(lista, doTipo(this.croqui.elementos, 'abertura'), this.ajustes.paredesInteiras ? ALTURA_DA_PAREDE : PAREDE_BAIXA));
  }

  private iluminar(): void {
    const { sol, raio, centro, ajustes } = this;
    const a = (ajustes.luz * Math.PI) / 180;
    const longe = Math.max(raio * 2, 12);
    sol.position.set(centro.x + Math.sin(a) * longe * 0.62, longe * 0.78, centro.z - Math.cos(a) * longe * 0.62);
    sol.target.position.copy(centro);
    sol.castShadow = ajustes.sombras;
    const { shadow } = sol;
    shadow.mapSize.set(2048, 2048);
    const c = shadow.camera;
    const alcance = raio * 1.05 + 2;
    [c.left, c.right, c.top, c.bottom, c.near, c.far] = [-alcance, alcance, alcance, -alcance, 0.5, longe * 2 + 10];
    c.updateProjectionMatrix();
    shadow.normalBias = Math.min(0.06, raio * 0.002);
    shadow.bias = -0.0004;
  }

  ajustar(novos: Ajustes): void {
    const antes = this.ajustes;
    this.ajustes = novos;
    this.nomes.visible = novos.nomes;
    if (antes.paredesInteiras !== novos.paredesInteiras) this.erguerParedes();
    if (antes.textos !== novos.textos) {
      const { material } = this.piso;
      material.map?.dispose();
      material.map = this.desenharPiso();
      material.needsUpdate = true;
    }
    if (antes.luz !== novos.luz || antes.sombras !== novos.sombras) this.iluminar();
  }

  /** Letreiros com o mesmo tamanho em relação à altura da imagem. */
  medirNomes(aberturaVertical: number, fracao: number): void {
    const h = 2 * Math.tan((aberturaVertical * Math.PI) / 360) * fracao;
    for (const s of this.nomes.children) s.scale.set(h * (s.userData.proporcao as number), h, 1);
  }

  destruir(): void {
    limpar(this.cena);
    limparMateriais();
  }
}

function alturaDe(o: Object3D): number {
  let topo = 0;
  o.updateMatrixWorld(true);
  const v = new Vector3();
  o.traverse((x) => {
    if (!(x instanceof Mesh)) return;
    const g = x.geometry as BufferGeometry;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    for (const cx of [min.x, max.x]) for (const cy of [min.y, max.y]) for (const cz of [min.z, max.z]) topo = Math.max(topo, v.set(cx, cy, cz).applyMatrix4(x.matrixWorld).y);
  });
  return topo;
}

function limpar(o: Object3D): void {
  o.traverse((x) => {
    if (!(x instanceof Mesh) && !(x instanceof Sprite)) return;
    (x.geometry as BufferGeometry).dispose();
    for (const m of [x.material].flat() as (Material & { map?: CanvasTexture | null })[]) {
      if (!m.map) continue;
      m.map.dispose();
      m.dispose();
    }
  });
}
