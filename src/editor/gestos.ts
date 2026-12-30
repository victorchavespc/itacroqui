// Interpreta dedo, mouse e caneta. Um dedo escolhe, arrasta ou desenha; dois dedos aproximam e deslocam a
// folha, e cancelam o que o primeiro dedo tinha começado.
import { avisar, useAviso } from '../comum/avisos.ts';
import { ambienteDe } from '../desenho/ambiente.ts';
import { contornoDoElemento } from '../desenho/elementos.ts';
import { medirFolha } from '../desenho/folha.ts';
import { LARGURA, POR_MM } from '../desenho/pincel.ts';
import { achar, criarParede, inserir } from '../dominio/croqui.ts';
import type { PontoEncaixado } from '../dominio/encaixe.ts';
import { distancia, meio, type Ponto, soma, sub, vezes } from '../dominio/geometria.ts';
import { ladoDaGrade } from '../dominio/grade.ts';
import { paredesPorMedir } from '../dominio/medidas.ts';
import { type Croqui, type Elemento, type Parede, podeMexer } from '../dominio/tipos.ts';
import { presoPelaAmarracao } from '../dominio/acompanhar.ts';
import {
  abrirAmarracao,
  avisarParedeMedida,
  criarDesenho,
  criarMedida,
  escolherLugar,
  lugaresParaEscolher,
  marcarCalibracao,
  marcarPontoFixo,
  selecionar,
} from './acoes.ts';
import { type Alca, alcasDe } from './alcas.ts';
import { arrastarAlca, arrastarElementos, type Condicoes, encaixarNaGrade, encaixarOuSoltar, type Passo, semLugarFixo } from './arrasto.ts';
import { croquiAtual, ensaiar, gravar, ler, mudar, pararVista, verTudo } from './estado.ts';
import { elementoEm, elementosNoLaco } from './toque.ts';
import { aproximar, enquadrar, paraLocal, pxPorMetro, telaLarga, type Vista } from './vista.ts';

/** Folgas em pixels. O dedo precisa de mais que o mouse. */
const FOLGA = {
  dedo: { inicio: 7, toque: 22, alca: 26, encaixe: 15 },
  fino: { inicio: 3, toque: 8, alca: 12, encaixe: 9 },
};
/** A partir daqui, quem encostou e arrastou está desenhando, e não acertando o primeiro ponto. */
const ARRASTO_DE_DESENHO = 26;

type Gesto =
  | { tipo: 'espera'; em: Ponto; alvo: Elemento | null; alca: { id: string; alca: Alca } | null; somar: boolean }
  | { tipo: 'mover'; em: Ponto; base: Croqui; ids: string[]; impedidas: Parede[] }
  | { tipo: 'alca'; base: Croqui; id: string; alca: Alca; desvio: Ponto; impedidas: Parede[] }
  | { tipo: 'vista'; em: Ponto; vista: Vista }
  | { tipo: 'pinca'; vista: Vista; centro: Ponto; aberta: number }
  | { tipo: 'laco'; a: Ponto }
  | { tipo: 'traco'; pontos: Ponto[]; ultimo: Ponto }
  | { tipo: 'ponto'; em: Ponto; preso: PontoEncaixado; arrastou: boolean }
  /** Escolha entre os lugares possíveis de um vestígio amarrado. */
  | { tipo: 'lugar'; em: Ponto; posicao: number }
  | { tipo: 'fim' };

export interface Ponteiro {
  id: number;
  /** Pixels a partir do canto do desenho. */
  p: Ponto;
  dedo: boolean;
  botao: number;
  /** Shift, Ctrl ou Command: soma à seleção. */
  somar: boolean;
  /** Alt: sem encaixe enquanto estiver apertado. */
  solto: boolean;
}

const semLupa = { lupa: null };
const folga = () => (ler().dedo ? FOLGA.dedo : FOLGA.fino);
const px = () => pxPorMetro(croquiAtual(), ler().vista);
const noLocal = (p: Ponto): Ponto => paraLocal(croquiAtual(), ler().vista, p);

/** Mantém um pedaço da folha sempre à vista. */
function limitar(v: Vista): Vista {
  const { tela, croqui } = ler();
  const [l, a] = [LARGURA * v.escala, medirFolha(croqui!).alturaTotal * POR_MM * v.escala];
  const entre = (x: number, min: number, max: number) => Math.min(Math.max(x, min), max);
  return { ...v, x: entre(v.x, tela.largura * 0.35 - l, tela.largura * 0.65), y: entre(v.y, tela.altura * 0.35 - a, tela.altura * 0.65) };
}

const escalaDaFolhaInteira = (): number => enquadrar(ler().tela, medirFolha(croquiAtual()).alturaTotal).escala;

export class Gestos {
  private ponteiros = new Map<number, Ponto>();
  private g: Gesto | null = null;
  private solto = false;
  private anterior = { quando: 0, id: '' };
  /** Barra de espaço apertada: o mouse desloca a folha. */
  espaco = false;

  /** Nenhum dedo ou botão encostado: a vista pode se mover sozinha. */
  get livre(): boolean {
    return this.ponteiros.size === 0;
  }

  desce(e: Ponteiro): void {
    if (!ler().croqui) return;
    pararVista();
    this.solto = e.solto;
    if (ler().dedo !== e.dedo) mudar({ dedo: e.dedo });
    this.ponteiros.set(e.id, e.p);
    if (this.ponteiros.size === 2) return this.comecarPinca();
    if (this.ponteiros.size > 2) return;
    if (e.botao === 2) return;
    if (e.botao === 1 || this.espaco) {
      this.g = { tipo: 'vista', em: e.p, vista: ler().vista };
      return;
    }
    const { ferramenta } = ler();
    if (ferramenta === 'selecionar') {
      const lugar = this.lugarEm(e.p);
      if (lugar !== null) {
        this.g = { tipo: 'lugar', em: e.p, posicao: lugar };
        return;
      }
      const alca = this.alcaEm(e.p);
      const alvo = alca ? null : this.elementoNa(e.p);
      this.g = { tipo: 'espera', em: e.p, alvo, alca, somar: e.somar || ler().varios };
    } else if (ferramenta === 'livre') {
      this.g = { tipo: 'traco', pontos: [noLocal(e.p)], ultimo: e.p };
    } else {
      const preso = this.encaixar(e.p);
      this.g = { tipo: 'ponto', em: e.p, preso, arrastou: false };
      mudar({ alvo: preso, guias: preso.guias, lupa: e.dedo ? e.p : null });
    }
  }

  move(e: Ponteiro): void {
    if (!ler().croqui) return;
    this.solto = e.solto;
    if (!this.ponteiros.has(e.id)) return this.paira(e);
    this.ponteiros.set(e.id, e.p);
    const { g } = this;
    if (!g) return;
    const { p } = e;
    switch (g.tipo) {
      case 'espera':
        if (distancia(p, g.em) > folga().inicio) this.decidir(g, e);
        return;
      case 'mover': {
        const d = vezes(sub(p, g.em), 1 / px());
        this.mostrar(arrastarElementos(g.base, g.ids, d, this.condicoes()), g);
        return;
      }
      case 'alca': {
        const passo = arrastarAlca(g.base, g.id, g.alca, soma(noLocal(p), g.desvio), this.condicoes());
        this.mostrar(passo, g);
        const exato = g.alca.tipo === 'ponta' || g.alca.tipo === 'vertice' || g.alca.tipo === 'borda';
        mudar({ alvo: passo.alvo ?? null, lupa: e.dedo && exato ? p : null });
        return;
      }
      case 'vista':
        mudar({ vista: limitar({ ...g.vista, x: g.vista.x + p.x - g.em.x, y: g.vista.y + p.y - g.em.y }), ajustada: false });
        return;
      case 'pinca':
        return this.pincar(g);
      case 'laco':
        mudar({ laco: { a: g.a, b: noLocal(p) } });
        return;
      case 'traco': {
        if (distancia(p, g.ultimo) < 3 || g.pontos.length >= 4000) return;
        g.ultimo = p;
        g.pontos.push(noLocal(p));
        const novo = criarDesenho('livre', g.pontos);
        if (novo) ensaiar(inserir(croquiAtual(), [{ ...novo, id: 'rascunho' }]));
        return;
      }
      case 'ponto': {
        if (!ler().inicio && ler().ferramenta !== 'ponto-fixo' && distancia(p, g.em) > ARRASTO_DE_DESENHO) {
          g.arrastou = true;
          mudar({ inicio: g.preso });
        }
        const preso = this.encaixar(p);
        mudar({ alvo: preso, guias: preso.guias, lupa: e.dedo ? p : null });
        return;
      }
      case 'lugar':
        // Arrastou: queria deslocar a folha.
        if (distancia(p, g.em) > folga().inicio * 2) this.g = ler().ajustada ? { tipo: 'fim' } : { tipo: 'vista', em: g.em, vista: ler().vista };
        return;
      case 'fim':
        return;
    }
  }

  sobe(e: Ponteiro): void {
    if (!this.ponteiros.delete(e.id) || !ler().croqui) return;
    const { g } = this;
    if (!g) return;
    if (g.tipo === 'pinca') {
      // O dedo que sobrou não pode virar um arrasto.
      this.g = this.ponteiros.size > 0 ? { tipo: 'fim' } : null;
      if (ler().vista.escala <= escalaDaFolhaInteira() * 1.04) verTudo();
      return;
    }
    if (this.ponteiros.size > 0) return;
    this.g = null;
    switch (g.tipo) {
      case 'espera':
        return this.tocar(g);
      case 'mover':
      case 'alca': {
        const { rascunho } = ler();
        mudar({ alvo: null, ...semLupa });
        if (g.impedidas.length > 0 && !rascunho) avisarParedeMedida(g.impedidas);
        gravar(rascunho ?? croquiAtual());
        return;
      }
      case 'laco': {
        const { laco, selecao } = ler();
        mudar({ laco: null });
        if (!laco) return;
        const croqui = croquiAtual();
        const pincel = { amb: ambienteDe(croqui) };
        const dentro = elementosNoLaco(croqui, laco.a, laco.b, (x) => contornoDoElemento(croqui, x, pincel));
        selecionar(e.somar ? [...new Set([...selecao, ...dentro])] : dentro);
        return;
      }
      case 'traco': {
        const novo = g.pontos.length > 2 ? criarDesenho('livre', g.pontos) : null;
        gravar(novo ? inserir(croquiAtual(), [novo]) : croquiAtual());
        return;
      }
      case 'ponto':
        return this.marcarPonto(g, this.encaixar(e.p));
      case 'lugar':
        return escolherLugar(g.posicao);
      case 'vista':
      case 'fim':
        return;
    }
  }

  /** O sistema tomou o toque para si, ou a pessoa apertou Esc no meio do gesto. */
  cancela(): void {
    this.ponteiros.clear();
    this.g = null;
    mudar({ rascunho: null, guias: [], alvo: null, laco: null, ...semLupa });
  }

  roda(p: Ponto, dx: number, dy: number, aproxima: boolean): void {
    if (!ler().croqui || this.g) return;
    pararVista();
    const { vista } = ler();
    if (aproxima) this.aproximar(Math.exp(-dy * 0.0022), p);
    else mudar({ vista: limitar({ ...vista, x: vista.x - dx, y: vista.y - dy }), ajustada: false });
  }

  aproximar(fator: number, centro: Ponto): void {
    const inteira = escalaDaFolhaInteira();
    const vista = limitar(aproximar(ler().vista, fator, centro, inteira * 0.7, inteira * 24));
    mudar({ vista, ajustada: false });
  }

  // -------------------------------------------------------------- partes

  private condicoes(): Condicoes {
    const croqui = croquiAtual();
    const { encaixe } = ler();
    return { amb: ambienteDe(croqui), tol: encaixe && !this.solto ? folga().encaixe / px() : 0, grade: croqui.grade.grudar && !this.solto ? ladoDaGrade(croqui) : null };
  }

  private encaixar(p: Ponto): PontoEncaixado {
    const { inicio, ferramenta } = ler();
    const croqui = croquiAtual();
    // Na foto o ponto vai exatamente onde a pessoa toca: nada nela serve de encaixe.
    if (ferramenta === 'calibrar') return { ponto: noLocal(p), tipo: 'livre', guias: [] };
    const { tol, grade } = this.condicoes();
    if (ferramenta === 'ponto-fixo') {
      const ignorar = semLugarFixo(croqui).filter((id) => achar(croqui, id)?.tipo !== 'referencia');
      return encaixarNaGrade(encaixarOuSoltar(croqui, noLocal(p), tol, { ignorar }), grade);
    }
    const r = encaixarOuSoltar(croqui, noLocal(p), tol, {
      angulos: true,
      ...(inicio ? { origem: inicio.ponto } : {}),
      ...(inicio?.ancora ? { ancoraDaOrigem: inicio.ancora } : {}),
    });
    return encaixarNaGrade(r, grade);
  }

  /** Lugar possível do vestígio que foi tocado. */
  private lugarEm(p: Ponto): number | null {
    const e = ler();
    const opcoes = lugaresParaEscolher(e);
    if (!opcoes) return null;
    const local = noLocal(p);
    const distancias = opcoes.lugares.map((l) => distancia(l, local));
    const menor = Math.min(...distancias);
    return menor <= Math.max(folga().alca / px(), 6 * ambienteDe(croquiAtual()).mm) ? distancias.indexOf(menor) : null;
  }

  private elementoNa(p: Ponto): Elemento | null {
    const croqui = croquiAtual();
    return elementoEm(croqui, noLocal(p), folga().toque / px(), ambienteDe(croqui));
  }

  private alcaEm(p: Ponto): { id: string; alca: Alca } | null {
    const { selecao, dedo } = ler();
    const croqui = croquiAtual();
    const e = selecao.length === 1 ? achar(croqui, selecao[0]!) : undefined;
    if (!e) return null;
    const local = noLocal(p);
    const limite = folga().alca / px();
    let melhor: { alca: Alca; d: number } | null = null;
    for (const alca of alcasDe(croqui, e, ambienteDe(croqui), px(), dedo)) {
      const d = distancia(alca.ponto, local);
      if (d <= limite && (!melhor || d < melhor.d)) melhor = { alca, d };
    }
    if (!melhor) return null;
    // Perto do meio do objeto, a intenção é mover, não puxar a alça.
    const centro = 'x' in e ? e : e.tipo === 'parede' || e.tipo === 'cota' ? meio(e.a, e.b) : null;
    if (centro && distancia(centro, local) < melhor.d) return null;
    return { id: e.id, alca: melhor.alca };
  }

  private mostrar(passo: Passo, g: { impedidas: Parede[] }): void {
    g.impedidas = passo.impedidas;
    // Quando o gesto mudaria uma parede medida, fica o último desenho válido.
    if (passo.impedidas.length === 0) ensaiar(passo.croqui, passo.guias);
  }

  /** O dedo saiu do lugar: vai mover, puxar uma alça, deslocar a folha ou abrir o laço? */
  private decidir(g: Extract<Gesto, { tipo: 'espera' }>, e: Ponteiro): void {
    const { selecao, ajustada, vista } = ler();
    const croqui = croquiAtual();
    if (g.alca) {
      const { id, alca } = g.alca;
      this.g = { tipo: 'alca', base: croqui, id, alca, desvio: sub(alca.ponto, noLocal(g.em)), impedidas: [] };
      return this.move(e);
    }
    const { alvo } = g;
    if (alvo && !g.somar) {
      const escolhido = selecao.includes(alvo.id);
      const parado = alvo.tipo === 'parede' || alvo.tipo === 'imagem' || alvo.tipo === 'via';
      // Com o dedo, só arrasta de primeira o que é seguro arrastar: mover parede sem querer muda o cômodo.
      const dePrimeira = !e.dedo || (ajustada && !parado);
      if (podeMexer(croqui, alvo) && (escolhido || dePrimeira)) {
        if (!escolhido) selecionar([alvo.id]);
        if (ler().selecao.length === 1 && presoPelaAmarracao(croqui, alvo)) {
          this.g = { tipo: 'fim' };
          avisar({ texto: 'O lugar deste vestígio vem das distâncias digitadas.', acao: { nome: 'Mudar', fazer: () => abrirAmarracao(alvo.id) } });
          return;
        }
        this.g = { tipo: 'mover', em: g.em, base: croqui, ids: ler().selecao, impedidas: [] };
        return this.move(e);
      }
      if (escolhido) {
        this.g = { tipo: 'fim' };
        avisar({ texto: 'Está travado. Toque em Destravar para mexer.' });
        return;
      }
    }
    if (!e.dedo) {
      this.g = { tipo: 'laco', a: noLocal(g.em) };
      return this.move(e);
    }
    this.g = ajustada ? { tipo: 'fim' } : { tipo: 'vista', em: g.em, vista };
    this.move(e);
  }

  private tocar(g: Extract<Gesto, { tipo: 'espera' }>): void {
    if (g.alca) return;
    const { selecao, painel } = ler();
    const { alvo } = g;
    if (!alvo) {
      if (!g.somar) selecionar([]);
      // No celular, tocar no vazio também fecha a gaveta.
      if (!telaLarga() && painel) mudar({ painel: null });
      return;
    }
    if (g.somar) {
      selecionar(selecao.includes(alvo.id) ? selecao.filter((id) => id !== alvo.id) : [...selecao, alvo.id]);
      return;
    }
    const agora = performance.now();
    const duplo = this.anterior.id === alvo.id && agora - this.anterior.quando < 380;
    this.anterior = { quando: agora, id: alvo.id };
    selecionar([alvo.id]);
    if (duplo && ler().selecao.length === 1) mudar({ painel: 'editar' });
  }

  private marcarPonto(g: Extract<Gesto, { tipo: 'ponto' }>, fim: PontoEncaixado): void {
    const { inicio, ferramenta } = ler();
    mudar({ alvo: null, guias: [], ...semLupa });
    if (ferramenta === 'ponto-fixo') return marcarPontoFixo(fim);
    if (!inicio) {
      mudar({ inicio: fim });
      return;
    }
    const perto = distancia(inicio.ponto, fim.ponto) * px() < (g.arrastou ? 14 : 8);
    if (perto) {
      // Tocar de novo no mesmo ponto encerra a sequência de paredes.
      if (!g.arrastou) mudar({ inicio: null });
      return;
    }
    const croqui = croquiAtual();
    if (ferramenta === 'parede') {
      const r = criarParede(croqui, inicio.ponto, fim.ponto);
      const seguinte: PontoEncaixado = { ponto: r.parede.b, ancora: { id: r.parede.id, ponto: 'b' }, tipo: 'ponto', guias: [] };
      if (!r.fechou) gravar(r.croqui, { inicio: seguinte, ultimaParede: r.parede.id });
      else {
        avisar(null);
        gravar(r.croqui, { inicio: null, ultimaParede: null, ferramenta: 'selecionar' });
        const falta = paredesPorMedir(r.croqui).length > 0;
        // Se o fechamento mexeu com a escala, o aviso que importa é o dela.
        if (!useAviso.getState().aviso) {
          avisar({ texto: falta ? `Cômodo fechado. ${ler().dedo ? 'Toque' : 'Clique'} em uma parede para digitar a medida dela.` : 'Cômodo fechado.' });
        }
      }
      return;
    }
    if (ferramenta === 'medida') return criarMedida(inicio, fim);
    if (ferramenta === 'calibrar') return marcarCalibracao(inicio.ponto, fim.ponto);
    const novo = criarDesenho(ferramenta, [inicio.ponto, fim.ponto]);
    if (novo) gravar(inserir(croqui, [novo]), { inicio: null, ferramenta: 'selecionar', selecao: [novo.id], painel: telaLarga() ? 'editar' : null });
    else mudar({ inicio: null });
  }

  private paira(e: Ponteiro): void {
    const { ferramenta } = ler();
    if (e.dedo || ferramenta === 'selecionar' || ferramenta === 'livre') return;
    const preso = this.encaixar(e.p);
    mudar({ alvo: preso, guias: preso.guias });
  }

  /** Forma do cursor do mouse, para mostrar o que o clique vai fazer. */
  cursor(p: Ponto): string {
    if (!ler().croqui) return 'default';
    if (this.espaco || this.g?.tipo === 'vista') return 'grab';
    if (this.g?.tipo === 'mover') return 'grabbing';
    if (ler().ferramenta !== 'selecionar') return 'crosshair';
    if (this.g) return '';
    if (this.lugarEm(p) !== null) return 'pointer';
    const alca = this.alcaEm(p)?.alca;
    if (alca) return alca.tipo === 'girar' ? 'grab' : alca.tipo === 'tamanho' ? 'nwse-resize' : 'move';
    return this.elementoNa(p) ? 'move' : 'default';
  }

  /** O mouse saiu do desenho. */
  sai(): void {
    if (!this.g && ler().alvo) mudar({ alvo: null, guias: [] });
  }

  private comecarPinca(): void {
    const [a, b] = [...this.ponteiros.values()] as [Ponto, Ponto];
    // O primeiro dedo podia estar arrastando ou marcando um ponto: nada disso fica.
    const { g } = this;
    if (g?.tipo === 'ponto' && g.arrastou) mudar({ inicio: null });
    mudar({ rascunho: null, guias: [], alvo: null, laco: null, ...semLupa });
    this.g = { tipo: 'pinca', vista: ler().vista, centro: meio(a, b), aberta: Math.max(20, distancia(a, b)) };
  }

  private pincar(g: Extract<Gesto, { tipo: 'pinca' }>): void {
    const [a, b] = [...this.ponteiros.values()] as [Ponto, Ponto];
    if (!a || !b) return;
    const inteira = escalaDaFolhaInteira();
    const centro = meio(a, b);
    const v = aproximar(g.vista, distancia(a, b) / g.aberta, g.centro, inteira * 0.7, inteira * 24);
    mudar({ vista: limitar({ ...v, x: v.x + centro.x - g.centro.x, y: v.y + centro.y - g.centro.y }), ajustada: false });
  }
}
