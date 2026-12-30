// Câmeras, gestos e fotografia da vista 3D. Só desenha quando algo muda, para não gastar bateria.
import { Box3, MathUtils, NoToneMapping, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { fonte } from '../desenho/ambiente.ts';
import type { Croqui } from '../dominio/tipos.ts';
import type { PontoDeVista } from '../dominio/volumes.ts';
import { type Ajustes, Cena } from './cena.ts';

export type Vista = 'cima' | 'inclinada' | 'olhos' | 'volante';

/** Quanto da imagem o desenho ocupa. */
const OCUPA = 0.9;

/** Distância focal, em milímetros, como numa câmera de filme de 35 mm. */
export const LENTES = [24, 35, 50, 85] as const;
export type Lente = (typeof LENTES)[number];

export const AVISO_DA_VISTA = 'Vista 3D ilustrativa, sem escala. Alturas não medidas.';
const OLHOS = 1.6;

export class Visor {
  private readonly tela = document.createElement('canvas');
  private readonly lugar: HTMLElement;
  private readonly gl: WebGLRenderer;
  private readonly cena: Cena;
  private readonly camera = new PerspectiveCamera(40, 1, 0.05, 4000);
  private readonly orbita: OrbitControls;
  private readonly observador: ResizeObserver;
  private vista: Vista = 'inclinada';
  private lente: Lente = 35;
  private giro = 0;
  private inclinacao = 0;
  private pedido = 0;
  private readonly dedos = new Map<number, { x: number; y: number }>();
  private andou = 0;

  /** A tela é criada aqui: depois de devolver a memória de vídeo, ela não serve para outra vista. */
  constructor(lugar: HTMLElement, croqui: Croqui, ajustes: Ajustes) {
    this.lugar = lugar;
    const { tela } = this;
    tela.setAttribute('role', 'img');
    tela.setAttribute('aria-label', `Vista em 3D: ${croqui.titulo}`);
    lugar.prepend(tela);
    try {
      this.gl = new WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
    } catch (erro) {
      tela.remove();
      throw erro;
    }
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.toneMapping = NoToneMapping;
    this.cena = new Cena(croqui, ajustes, this.gl.capabilities.maxTextureSize);
    this.orbita = new OrbitControls(this.camera, tela);
    this.orbita.maxPolarAngle = Math.PI / 2 - 0.03;
    this.orbita.zoomToCursor = true;
    this.orbita.addEventListener('change', this.pedir);
    this.observador = new ResizeObserver(() => this.redimensionar());
    this.observador.observe(lugar);
    tela.addEventListener('pointerdown', this.descer);
    tela.addEventListener('pointermove', this.mexer);
    tela.addEventListener('pointerup', this.subir);
    tela.addEventListener('pointercancel', this.subir);
    tela.addEventListener('wheel', this.rolar, { passive: false });
    addEventListener('keydown', this.tecla);
    this.redimensionar();
    this.ver('inclinada');
  }

  destruir(): void {
    cancelAnimationFrame(this.pedido);
    this.observador.disconnect();
    removeEventListener('keydown', this.tecla);
    this.orbita.dispose();
    this.cena.destruir();
    this.gl.dispose();
    // Devolve a memória de vídeo na hora: o iPhone aceita poucas vistas abertas.
    this.gl.forceContextLoss();
    this.tela.remove();
  }

  private readonly pedir = (): void => {
    cancelAnimationFrame(this.pedido);
    this.pedido = requestAnimationFrame(() => this.desenhar());
  };

  private desenhar(): void {
    // Perto da câmera nada é desenhado, tanto mais longe quanto mais alto se está: é o que evita faces piscando.
    const perto = this.aPe ? 0.05 : Math.max(0.05, this.camera.position.distanceTo(this.orbita.target) * 0.04);
    if (perto !== this.camera.near) {
      this.camera.near = perto;
      this.camera.updateProjectionMatrix();
    }
    this.cena.medirNomes(this.camera.fov, 0.05 * Math.min(1, this.camera.aspect));
    this.gl.render(this.cena.cena, this.camera);
  }

  private redimensionar(): void {
    const { clientWidth: l, clientHeight: h } = this.lugar;
    if (!l || !h) return;
    this.gl.setSize(l, h, false);
    this.abrirLente(l / h);
    if (this.vista === 'cima' || this.vista === 'inclinada') this.enquadrar();
    this.desenhar();
  }

  /** A lente vale para o lado maior da imagem, como na câmera. De cima, a lente é comprida, para nada parecer tombado. */
  private abrirLente(proporcao: number): void {
    const maior = 2 * Math.atan(18 / (this.vista === 'cima' ? 135 : this.lente));
    const vertical = proporcao >= 1 ? 2 * Math.atan(Math.tan(maior / 2) / proporcao) : maior;
    this.camera.aspect = proporcao;
    this.camera.fov = MathUtils.radToDeg(vertical);
    this.camera.updateProjectionMatrix();
  }

  /** Chega o mais perto que dá sem cortar nada do que está desenhado. */
  private enquadrar(): void {
    const deCima = this.vista === 'cima';
    const [a, b] = [MathUtils.degToRad(42), MathUtils.degToRad(this.camera.aspect > 1 ? -28 : -14)];
    // Um nada para baixo da folha, para o alto da folha ficar no alto da tela.
    const para = deCima ? new Vector3(0, 1, 0.0005).normalize() : new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
    const direita = new Vector3(0, 1, 0).cross(para).normalize();
    const acima = para.clone().cross(direita);
    const ty = Math.tan(MathUtils.degToRad(this.camera.fov / 2)) * OCUPA;
    const tx = ty * this.camera.aspect;
    const pontos = this.cena.extremos();
    const alvo = new Box3().setFromPoints(pontos).getCenter(new Vector3());
    let longe = 0;
    // De perto, o que está na frente parece maior: o meio do que se vê não é o meio do desenho. Três voltas bastam.
    for (let volta = 0; volta < 4; volta++) {
      const vistos = pontos.map((p) => {
        const v = p.clone().sub(alvo);
        return { x: v.dot(direita), y: v.dot(acima), z: v.dot(para) };
      });
      longe = Math.max(1, ...vistos.map(({ x, y, z }) => Math.max(Math.abs(x) / tx, Math.abs(y) / ty) + z));
      if (volta === 3) break;
      const meio = (eixo: 'x' | 'y') => {
        const l = vistos.map((v) => v[eixo] / (longe - v.z));
        return ((Math.min(...l) + Math.max(...l)) / 2) * longe;
      };
      alvo.addScaledVector(direita, meio('x')).addScaledVector(acima, meio('y'));
    }
    this.camera.position.copy(alvo).addScaledVector(para, longe);
    // Gira em volta de um ponto do piso.
    this.orbita.target.copy(alvo).addScaledVector(para, -alvo.y / para.y);
    this.orbita.maxDistance = this.cena.raio * 12;
    this.orbita.minDistance = 0.8;
    this.orbita.update();
  }

  ver(vista: Vista, daqui?: PontoDeVista): void {
    this.vista = vista;
    const orbitando = vista === 'cima' || vista === 'inclinada';
    this.orbita.enabled = orbitando;
    this.orbita.enableRotate = vista !== 'cima';
    this.abrirLente(this.camera.aspect);
    if (orbitando) this.enquadrar();
    else {
      const { centro, croqui } = this.cena;
      const { x, y, largura, altura } = croqui.folha;
      const d = daqui ?? { onde: { x: x + largura / 2, y: y + altura + this.cena.raio * 0.12 }, altura: OLHOS, giro: 0 };
      this.camera.position.set(d.onde.x, d.altura, d.onde.y);
      this.giro = MathUtils.degToRad(-d.giro);
      this.inclinacao = daqui ? -0.04 : -Math.atan2(OLHOS, Math.max(3, Math.hypot(centro.x - d.onde.x, centro.z - d.onde.y))) * 0.8;
      this.olhar();
    }
    this.pedir();
  }

  private olhar(): void {
    this.camera.rotation.set(this.inclinacao, this.giro, 0, 'YXZ');
    this.pedir();
  }

  usarLente(lente: Lente): void {
    this.lente = lente;
    this.abrirLente(this.camera.aspect);
    this.pedir();
  }

  ajustar(ajustes: Ajustes): void {
    this.cena.ajustar(ajustes);
    this.pedir();
  }

  // -------------------------------------------------------------- olhar em volta e andar

  private get aPe(): boolean {
    return this.vista === 'olhos' || this.vista === 'volante';
  }

  private readonly descer = (e: PointerEvent): void => {
    if (!this.aPe) return;
    this.tela.setPointerCapture(e.pointerId);
    this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.andou = 0;
  };

  private readonly mexer = (e: PointerEvent): void => {
    const antes = this.dedos.get(e.pointerId);
    if (!this.aPe || !antes) return;
    const agora = { x: e.clientX, y: e.clientY };
    this.dedos.set(e.pointerId, agora);
    this.andou += Math.hypot(agora.x - antes.x, agora.y - antes.y);
    if (this.dedos.size > 1) return;
    const porPonto = MathUtils.degToRad(this.camera.fov) / this.tela.clientHeight;
    this.giro += (agora.x - antes.x) * porPonto;
    this.inclinacao = MathUtils.clamp(this.inclinacao + (agora.y - antes.y) * porPonto, -1.4, 1.2);
    this.olhar();
  };

  private readonly subir = (e: PointerEvent): void => {
    if (!this.dedos.delete(e.pointerId) || this.vista !== 'olhos' || this.andou > 8 || e.type === 'pointercancel') return;
    // Um toque no piso leva quem olha até lá.
    const caixa = this.tela.getBoundingClientRect();
    const raio = new Raycaster();
    raio.setFromCamera(new Vector2(((e.clientX - caixa.left) / caixa.width) * 2 - 1, 1 - ((e.clientY - caixa.top) / caixa.height) * 2), this.camera);
    const ponto = raio.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!ponto || ponto.distanceTo(this.cena.centro) > this.cena.raio * 3) return;
    this.camera.position.set(ponto.x, OLHOS, ponto.z);
    this.pedir();
  };

  private readonly rolar = (e: WheelEvent): void => {
    if (!this.aPe) return;
    e.preventDefault();
    if (this.vista === 'olhos') this.andar(-Math.sign(e.deltaY) * 0.4, 0);
  };

  private andar(frente: number, lado: number): void {
    const [s, c] = [Math.sin(this.giro), Math.cos(this.giro)];
    this.camera.position.x += -s * frente + c * lado;
    this.camera.position.z += -c * frente - s * lado;
    this.pedir();
  }

  private readonly tecla = (e: KeyboardEvent): void => {
    if (!this.aPe || (e.target as Element).closest?.('input, select, textarea')) return;
    const passo = { ArrowUp: [0.4, 0], ArrowDown: [-0.4, 0] }[e.key];
    if (passo && this.vista === 'olhos') this.andar(passo[0]!, passo[1]!);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      this.giro += e.key === 'ArrowLeft' ? 0.08 : -0.08;
      this.olhar();
    } else return;
    e.preventDefault();
  };

  // -------------------------------------------------------------- fotografia

  /** O maior lado que este aparelho consegue fotografar. */
  get maiorFoto(): number {
    return this.gl.capabilities.maxTextureSize;
  }

  /** Imagem do que está na tela, no tamanho pedido, com o aviso escrito embaixo. */
  foto(largura: number, altura: number): HTMLCanvasElement {
    const saida = document.createElement('canvas');
    saida.width = largura;
    saida.height = altura;
    const faixa = Math.round(altura * 0.05);
    const { aspect } = this.camera;
    const pontos = this.gl.getPixelRatio();
    try {
      this.gl.setPixelRatio(1);
      this.gl.setSize(largura, altura - faixa, false);
      this.abrirLente(largura / (altura - faixa));
      this.desenhar();
      const ctx = saida.getContext('2d')!;
      ctx.drawImage(this.gl.domElement, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, altura - faixa, largura, faixa);
      ctx.fillStyle = '#15181b';
      ctx.font = fonte(faixa * 0.56, 500, true);
      ctx.textBaseline = 'middle';
      ctx.fillText(AVISO_DA_VISTA, faixa * 0.6, altura - faixa / 2 + faixa * 0.03);
    } finally {
      this.gl.setPixelRatio(pontos);
      const { clientWidth, clientHeight } = this.lugar;
      this.gl.setSize(clientWidth, clientHeight, false);
      this.abrirLente(aspect);
      this.desenhar();
    }
    return saida;
  }
}
