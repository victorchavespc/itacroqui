// O que os botões e gestos do editor fazem.
import { acharSimbolo, descricaoPadrao, type Simbolo } from '../biblioteca/biblioteca.ts';
import { ambienteDe } from '../desenho/ambiente.ts';
import type { Base, MedidasDoComodo } from '../dominio/bases.ts';
import { ESPESSURA_PADRAO, montarComodo } from '../dominio/bases.ts';
import { caixaDoConteudo } from '../dominio/caixas.ts';
import {
  achar,
  ajustarDesenhoACota,
  agrupar as agruparNoCroqui,
  comGrupo,
  conteudoDoComodo,
  definirMedidaDaParede,
  desagrupar as desagruparNoCroqui,
  duplicar as duplicarNoCroqui,
  girarElementos,
  inserir,
  mover,
  novoId,
  ordenar as ordenarNoCroqui,
  remover,
  travar as travarNoCroqui,
  trocar,
  trocarParedes,
} from '../dominio/croqui.ts';
import { encaixarAbertura, encaixarObjeto, type PontoEncaixado } from '../dominio/encaixe.ts';
import { distancia, mesmoPonto, type Ponto, soma } from '../dominio/geometria.ts';
import { type Medivel, temEscala } from '../dominio/medidas.ts';
import { escreverMedida } from '../dominio/numeros.ts';
import { MARCADOR_MM, NORTE_MM, tamanhoDesenhado } from '../dominio/papel.ts';
import { comprimento, corpoDaParede, espessuraParaFora, prenderNaParede, voltaFechada } from '../dominio/paredes.ts';
import {
  type Abertura,
  type Cota,
  type Croqui,
  doTipo,
  type Elemento,
  type Medida,
  type Parede,
  podeMexer,
  type Vestigio,
} from '../dominio/tipos.ts';
import { proximoNumero } from '../dominio/vestigios.ts';
import { avisar } from '../comum/avisos.ts';
import { croquiAtual, type EstadoDoEditor, type Ferramenta, gravar, ler, mudar, type Painel } from './estado.ts';
import { ateOElemento } from './toque.ts';
import { paraLocal, pxPorMetro, telaLarga } from './vista.ts';

const CALCULADA: Medida = { tipo: 'calculada' };

// ---------------------------------------------------------------- ferramentas e painéis

export function usarFerramenta(ferramenta: Ferramenta): void {
  mudar({ ferramenta, selecao: [], painel: null, inicio: null, alvo: null, guias: [], rascunho: null, varios: false, ultimaParede: null });
}

export function abrirPainel(painel: Painel | null): void {
  const { ferramenta } = ler();
  mudar({ painel, ...(painel && ferramenta !== 'selecionar' ? { ferramenta: 'selecionar', inicio: null, ultimaParede: null } : {}), ...(painel && painel !== 'editar' ? { selecao: [], varios: false } : {}) });
}

/** Volta ao estado de repouso: nada selecionado, nenhuma ferramenta de desenho. */
export function pronto(): void {
  mudar({ ferramenta: 'selecionar', selecao: [], painel: null, inicio: null, alvo: null, guias: [], rascunho: null, varios: false, ultimaParede: null });
}

export function selecionar(ids: readonly string[]): void {
  const { selecao, painel, croqui } = ler();
  const nova = croqui ? comGrupo(croqui, ids) : [...ids];
  const igual = nova.length === selecao.length && nova.every((id) => selecao.includes(id));
  if (igual) return;
  // No computador há lugar para o formulário ao lado do desenho; no celular ele só abre em "Editar".
  let proximo: Painel | null = null;
  if (telaLarga()) proximo = nova.length > 0 ? 'editar' : painel === 'editar' ? null : painel;
  else if (painel === 'editar' && nova.length === 1) proximo = 'editar';
  mudar({ selecao: nova, painel: proximo });
}

export const selecionados = (e: EstadoDoEditor): Elemento[] => {
  const croqui = e.rascunho ?? e.croqui;
  return croqui ? croqui.elementos.filter((x) => e.selecao.includes(x.id)) : [];
};

// ---------------------------------------------------------------- colocar

/** Centro da parte visível do desenho, sem sair da folha. */
function centroDaVista(): Ponto {
  const { croqui, vista, tela } = ler();
  const c = paraLocal(croqui!, vista, { x: tela.largura / 2, y: tela.altura / 2 });
  const { folha } = croqui!;
  const dentro = (v: number, inicio: number, tamanho: number) => Math.min(Math.max(v, inicio + tamanho * 0.15), inicio + tamanho * 0.85);
  return { x: dentro(c.x, folha.x, folha.largura), y: dentro(c.y, folha.y, folha.altura) };
}

/**
 * O mais perto possível do ponto, sem cobrir o que já está desenhado. `numero` é onde fica o marcador do
 * vestígio, contado a partir do objeto.
 */
function lugarLivre(croqui: Croqui, p: Ponto, o: { largura: number; altura: number } = { largura: 0, altura: 0 }, numero: Ponto | null = null): Ponto {
  const amb = ambienteDe(croqui);
  // O ideal é sobrar espaço para o dedo; depois, caber inteiro; se nem isso der, ao menos o lado menor.
  const [maior, menor] = [Math.max(o.largura, o.altura) / 2, Math.min(o.largura, o.altura) / 2];
  const raios = [Math.max(9 * amb.mm, maior), Math.max(5 * amb.mm, maior), Math.max(5 * amb.mm, menor)];
  const passo = Math.max(6 * amb.mm, menor * 0.6);
  const { folha } = croqui;
  const perto = [p];
  for (let volta = 1; volta <= 6; volta++) {
    for (let i = 0; i < 4 + volta * 4; i++) {
      const a = (i / (4 + volta * 4)) * 2 * Math.PI;
      perto.push({ x: p.x + Math.cos(a) * passo * volta, y: p.y + Math.sin(a) * passo * volta });
    }
  }
  const candidatos = perto.filter((q) => q.x > folha.x && q.y > folha.y && q.x < folha.x + folha.largura && q.y < folha.y + folha.altura);
  const estorvos = croqui.elementos.filter((e) => e.tipo !== 'imagem');
  const cabe = (q: Ponto, raio: number) =>
    estorvos.every(
      (e) => ateOElemento(croqui, e, q, amb) >= raio && (!numero || ateOElemento(croqui, e, soma(q, numero), amb) >= (MARCADOR_MM + 2) * amb.mm),
    );
  // Sem espaço livre, ao menos não fica exatamente em cima de outro.
  const longeDosCentros = (q: Ponto) => estorvos.every((e) => !('x' in e) || distancia(e, q) >= passo * 0.9);
  for (const r of raios) {
    const livre = candidatos.find((q) => cabe(q, r));
    if (livre) return livre;
  }
  return candidatos.find(longeDosCentros) ?? p;
}

export function colocarSimbolo(id: string, onde?: Ponto): void {
  const s = acharSimbolo(id);
  const croqui = croquiAtual();
  if (!s) return;
  if (s.encaixe) return colocarAbertura(s, onde);
  if (s.vestigio) return colocarVestigio(s, onde);
  const p = onde ?? lugarLivre(croqui, centroDaVista(), s);
  const r = { ...p, largura: s.largura, altura: s.altura, giro: 0 };
  const { dx, dy } = ler().encaixe && onde ? encaixarObjeto(croqui, r, 14 / pxPorMetro(croqui, ler().vista), []) : { dx: 0, dy: 0 };
  const novo: Elemento = { id: novoId(), tipo: 'simbolo', simbolo: s.id, x: p.x + dx, y: p.y + dy, giro: 0, largura: s.largura, altura: s.altura, espelhar: false, travado: false };
  colocado(inserir(croqui, [novo]), novo.id);
}

function colocado(croqui: Croqui, id: string): void {
  gravar(croqui, { selecao: [id], ferramenta: 'selecionar', painel: telaLarga() ? 'editar' : null, varios: false });
}

function colocarAbertura(s: Simbolo, onde?: Ponto): void {
  const croqui = croquiAtual();
  const alvo = onde ?? centroDaVista();
  const achada = encaixarAbertura(croqui, alvo, s.largura, 0.1);
  if (!achada) {
    avisar({ texto: 'Desenhe uma parede primeiro. Porta e janela encaixam nela.', erro: true });
    return;
  }
  const paredes = doTipo(croqui.elementos, 'parede');
  // Tenta a parede mais próxima e, se não houver lugar livre nela, as outras.
  const ordem = [paredes.find((w) => w.id === achada.parede)!, ...paredes.filter((w) => w.id !== achada.parede)];
  for (const w of ordem) {
    const largura = Math.min(s.largura, comprimento(w) * 0.9);
    const desejada = w.id === achada.parede ? achada.posicao : comprimento(w) / 2;
    const posicao = vaoLivre(croqui, w, desejada, largura);
    if (posicao === null) continue;
    const nova: Abertura = { id: novoId(), tipo: 'abertura', parede: w.id, posicao, largura, simbolo: s.id, espelhar: false, paraFora: false, travado: false };
    colocado(inserir(croqui, [nova]), nova.id);
    return;
  }
  avisar({ texto: 'Não há espaço livre nas paredes para colocar mais uma.', erro: true });
}

/** Posição sem outra porta ou janela, o mais perto possível da desejada. */
export function vaoLivre(croqui: Croqui, w: Parede, desejada: number, largura: number, ignorar?: string): number | null {
  const outras = doTipo(croqui.elementos, 'abertura').filter((o) => o.parede === w.id && o.id !== ignorar);
  const livre = (p: number) => outras.every((o) => Math.abs(o.posicao - p) >= (o.largura + largura) / 2 - 1e-6);
  const total = comprimento(w);
  for (let d = 0; d <= total; d += 0.05) {
    for (const p of [desejada + d, desejada - d]) {
      const preso = prenderNaParede(w, p, largura);
      if (Math.abs(preso - p) < 0.051 && livre(preso)) return preso;
    }
  }
  return null;
}

export function colocarVestigio(s: Simbolo | null, onde?: Ponto): void {
  const croqui = croquiAtual();
  const amb = ambienteDe(croqui);
  const numero = proximoNumero(croqui.elementos);
  const base = { largura: s?.largura ?? 0.05, altura: s?.altura ?? 0.05 };
  const t = tamanhoDesenhado({ simbolo: s?.id ?? null, ...base }, amb);
  const marcadorMm = s ? { dx: t.largura / 2 / amb.mm + MARCADOR_MM + 1.4, dy: -Math.min(t.altura / 2 / amb.mm, 5) } : { dx: 0, dy: 0 };
  const p = onde ?? lugarLivre(croqui, centroDaVista(), t, s ? { x: marcadorMm.dx * amb.mm, y: marcadorMm.dy * amb.mm } : null);
  const novo: Vestigio = {
    id: novoId(),
    tipo: 'vestigio',
    numero,
    descricao: s ? descricaoPadrao(s) : `Vestígio ${numero}`,
    simbolo: s?.id ?? null,
    ...p,
    giro: 0,
    ...base,
    espelhar: false,
    marcadorMm,
    travado: false,
  };
  colocado(inserir(croqui, [novo]), novo.id);
}

export function colocarTexto(onde?: Ponto): void {
  const croqui = croquiAtual();
  const p = onde ?? lugarLivre(croqui, centroDaVista());
  const novo: Elemento = { id: novoId(), tipo: 'texto', ...p, giro: 0, texto: 'Texto', tamanho: 'normal', negrito: false, travado: false };
  gravar(inserir(croqui, [novo]), { selecao: [novo.id], ferramenta: 'selecionar', painel: 'editar', varios: false });
}

/** Só há uma seta de norte por croqui: se já existe, é selecionada. */
export function colocarNorte(): void {
  const croqui = croquiAtual();
  const existente = doTipo(croqui.elementos, 'norte')[0];
  if (existente) {
    mudar({ selecao: [existente.id], painel: 'editar', ferramenta: 'selecionar' });
    return;
  }
  const amb = ambienteDe(croqui);
  const { folha } = croqui;
  // Fora do cômodo, à direita: a folha cresce para caber.
  const c = caixaDoConteudo(croqui, amb) ?? { x: folha.x, y: folha.y, largura: folha.largura - 20 * amb.mm, altura: 0 };
  const onde = { x: c.x + c.largura + (NORTE_MM.raio + 4) * amb.mm, y: c.y + (NORTE_MM.topo + 1) * amb.mm };
  const novo: Elemento = { id: novoId(), tipo: 'norte', ...onde, giro: 0, travado: false };
  gravar(inserir(croqui, [novo]), { selecao: [novo.id], painel: 'editar', ferramenta: 'selecionar' });
}

/** Outro cômodo no mesmo croqui, à direita do que já existe. */
export function colocarComodo(base: Base, medidas: MedidasDoComodo, comMoveis: boolean): void {
  const croqui = croquiAtual();
  const paredes = doTipo(croqui.elementos, 'parede');
  const mm = ambienteDe(croqui).mm;
  const direita = (w: Parede) => Math.max(...corpoDaParede(w).map((p) => p.x));
  const vizinha = paredes.length > 0 ? paredes.reduce((r, w) => (direita(w) > direita(r) ? w : r)) : null;
  // Encostado: a parede entre os dois cômodos é uma só.
  const lugar = vizinha
    ? { origem: { x: direita(vizinha), y: Math.min(vizinha.a.y, vizinha.b.y) }, aoLado: { espessura: vizinha.espessura } }
    : { origem: { x: croqui.folha.x + 16 * mm, y: croqui.folha.y + 16 * mm } };
  const novos = montarComodo(base, medidas, { ...lugar, comMoveis, tamanho: acharSimbolo });
  const comNovos = inserir(croqui, novos);
  const primeiro = paredes.length === 0 && medidas.origem !== null;
  gravar(primeiro ? { ...comNovos, emEscala: true } : comNovos, { selecao: novos.map((e) => e.id), painel: null, ferramenta: 'selecionar', varios: false });
}

// ---------------------------------------------------------------- desenhar com dois pontos

export function criarParede(croqui: Croqui, a: PontoEncaixado, b: PontoEncaixado): { croqui: Croqui; parede: Parede; fechou: boolean } {
  const paredes = doTipo(croqui.elementos, 'parede');
  // Continua a mesma face quando a parede nasce na ponta de outra.
  const anterior = paredes.find((w) => mesmoPonto(w.b, a.ponto));
  const parede: Parede = {
    id: novoId(),
    tipo: 'parede',
    a: a.ponto,
    b: b.ponto,
    espessura: anterior?.espessura ?? ESPESSURA_PADRAO,
    lado: anterior?.lado ?? 1,
    medida: CALCULADA,
    mostrarMedida: false,
    travado: false,
  };
  const com = inserir(croqui, [parede]);
  const todas = doTipo(com.elementos, 'parede');
  const fechou = voltaFechada(todas, parede.id) !== null;
  return { croqui: fechou ? trocarParedes(com, espessuraParaFora(todas, parede.id)) : com, parede, fechou };
}

/** Medida entre dois pontos. Se forem as duas pontas da mesma parede, mostra a medida da própria parede. */
export function criarMedida(a: PontoEncaixado, b: PontoEncaixado): void {
  const croqui = croquiAtual();
  const mesma = a.ancora && a.ancora.id === b.ancora?.id ? achar(croqui, a.ancora.id) : undefined;
  if (mesma?.tipo === 'parede' && [a.ancora!.ponto, b.ancora!.ponto].sort().join() === 'a,b') {
    gravar(trocar<Parede>(croqui, mesma.id, (w) => ({ ...w, mostrarMedida: true })), { selecao: [mesma.id], painel: 'editar', inicio: null, alvo: null });
    return;
  }
  const ponta = (p: PontoEncaixado) => (p.ancora ? { ...p.ponto, ancora: p.ancora } : { ...p.ponto });
  const nova: Cota = { id: novoId(), tipo: 'cota', a: ponta(a), b: ponta(b), afastamentoMm: 0, medida: CALCULADA, travado: false };
  gravar(inserir(croqui, [nova]), { selecao: [nova.id], painel: 'editar', inicio: null, alvo: null });
}

export function criarDesenho(ferramenta: Ferramenta, pontos: readonly Ponto[]): Elemento | null {
  const [a, b] = [pontos[0]!, pontos.at(-1)!];
  const estilo = { cor: 'preto', espessura: 'media', tracejada: false, travado: false } as const;
  if (ferramenta === 'linha' || ferramenta === 'seta') {
    return { id: novoId(), tipo: 'linha', pontos: [a, b], livre: false, seta: ferramenta === 'seta' ? 'fim' : 'nenhuma', ...estilo };
  }
  if (ferramenta === 'livre') return { id: novoId(), tipo: 'linha', pontos: [...pontos], livre: true, seta: 'nenhuma', ...estilo };
  if (ferramenta === 'retangulo' || ferramenta === 'elipse') {
    const [largura, altura] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
    if (largura < 1e-6 || altura < 1e-6) return null;
    return { id: novoId(), tipo: 'forma', forma: ferramenta, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, giro: 0, largura, altura, fundo: 'nenhum', ...estilo };
  }
  return null;
}

// ---------------------------------------------------------------- selecionados

/** Muda campos de um elemento, se ele ainda existir. */
export function alterar(id: string, campos: Record<string, unknown>): void {
  const croqui = croquiAtual();
  const e = achar(croqui, id);
  if (!e || Object.entries(campos).every(([k, v]) => (e as unknown as Record<string, unknown>)[k] === v)) return;
  gravar(trocar(croqui, id, (x) => ({ ...x, ...campos }) as Elemento));
}

const naSelecao = () => ler().selecao;

export function excluir(ids = naSelecao()): void {
  const croqui = croquiAtual();
  const alvos = ids.filter((id) => {
    const e = achar(croqui, id);
    return e && podeMexer(croqui, e);
  });
  if (alvos.length === 0) {
    avisar({ texto: 'Está travado. Toque em Destravar para poder excluir.', erro: true });
    return;
  }
  gravar(remover(croqui, alvos), { selecao: [], painel: null, varios: false });
}

export function duplicar(): void {
  const croqui = croquiAtual();
  const passo = 6 * ambienteDe(croqui).mm;
  const { croqui: novo, novos } = duplicarNoCroqui(croqui, naSelecao(), { x: passo, y: passo });
  gravar(novo, { selecao: novos });
}

export function girar(graus = 90): void {
  const croqui = croquiAtual();
  gravar(girarElementos(croqui, naSelecao(), graus, ambienteDe(croqui)));
}

/** Porta e janela têm quatro posições: abre para dentro ou para fora, com a dobradiça de um lado ou do outro. */
export function virarAbertura(): void {
  const o = achar(croquiAtual(), naSelecao()[0] ?? '');
  if (o?.tipo !== 'abertura') return;
  gravar(trocar<Abertura>(croquiAtual(), o.id, (a) => ({ ...a, espelhar: !a.espelhar, paraFora: a.espelhar ? !a.paraFora : a.paraFora })));
}

export function travar(): void {
  const croqui = croquiAtual();
  const alvos = croqui.elementos.filter((e) => naSelecao().includes(e.id));
  gravar(travarNoCroqui(croqui, naSelecao(), !alvos.every((e) => e.travado)));
}

export const agrupar = (): void => gravar(agruparNoCroqui(croquiAtual(), naSelecao()), { varios: false });
export const desagrupar = (): void => gravar(desagruparNoCroqui(croquiAtual(), naSelecao()));
export const ordenar = (para: 'frente' | 'tras'): void => gravar(ordenarNoCroqui(croquiAtual(), naSelecao(), para));

/** Seleciona o cômodo inteiro, com o que está dentro dele. */
export function selecionarComodo(): void {
  const croqui = croquiAtual();
  const w = naSelecao().map((id) => achar(croqui, id)).find((e) => e?.tipo === 'parede' || e?.tipo === 'abertura');
  if (!w) return;
  mudar({ selecao: conteudoDoComodo(croqui, w.tipo === 'abertura' ? w.parede : w.id), painel: null });
}

export function empurrar(d: Ponto): void {
  const r = mover(croquiAtual(), naSelecao(), d);
  if (r.impedidas.length > 0) avisarParedeMedida(r.impedidas);
  else gravar(r.croqui);
}

export function avisarParedeMedida(impedidas: readonly Parede[]): void {
  const w = impedidas[0]!;
  const valor = w.medida.tipo === 'calculada' ? '' : ` (${escreverMedida(w.medida.valor, w.medida.casas)})`;
  avisar({
    texto: `Isso mudaria uma parede com medida digitada${valor}. Para mudar, edite a medida dela.`,
    acao: { nome: 'Editar', fazer: () => mudar({ selecao: [w.id], painel: 'editar', ferramenta: 'selecionar' }) },
  });
}

// ---------------------------------------------------------------- medidas digitadas

export function definirMedida(id: string, medida: Medida): void {
  const croqui = croquiAtual();
  const e = achar(croqui, id);
  if (e?.tipo === 'parede') {
    const comMostrar = trocar<Parede>(croqui, id, (w) => ({ ...w, mostrarMedida: medida.tipo === 'calculada' ? w.mostrarMedida : true }));
    gravar(definirMedidaDaParede(comMostrar, id, medida));
  } else if (e?.tipo === 'cota') gravar(trocar<Cota>(croqui, id, (c) => ({ ...c, medida })));
}

/** Leva o desenho até a medida digitada. Null quando não dá para saber o que mover. */
export function desenhoComMedida(croqui: Croqui, e: Medivel): Croqui | null {
  return e.tipo === 'parede' ? definirMedidaDaParede(croqui, e.id, e.medida) : ajustarDesenhoACota(croqui, e.id);
}

/** Medida recém-criada, sem número e sem escala para calcular, não tem o que mostrar: é descartada. */
export function fecharEdicao(): void {
  const { selecao, ferramenta } = ler();
  const croqui = croquiAtual();
  const e = selecao.length === 1 ? achar(croqui, selecao[0]!) : undefined;
  const vazia = e?.tipo === 'cota' && e.medida.tipo === 'calculada' && !temEscala(croqui);
  if (vazia) {
    gravar(remover(croqui, [e.id]), { selecao: [], painel: null });
    avisar({ texto: 'Medida descartada. Sem escala, só aparece o número que você digitar.' });
    return;
  }
  mudar({ painel: null, ...(ferramenta === 'medida' ? { selecao: [] } : {}) });
}

/** Distância da porta ou janela até cada canto do cômodo, da esquerda para a direita ou de cima para baixo. */
export function distanciasDoCanto(croqui: Croqui, o: Abertura): { nome: string; distancia: number; posicao: (distancia: number) => number }[] {
  const w = achar(croqui, o.parede);
  if (w?.tipo !== 'parede') return [];
  const [total, meia] = [comprimento(w), o.largura / 2];
  const lados = [
    { distancia: o.posicao - meia, posicao: (d: number) => d + meia },
    { distancia: total - o.posicao - meia, posicao: (d: number) => total - d - meia },
  ];
  const deitada = Math.abs(w.b.x - w.a.x) >= Math.abs(w.b.y - w.a.y);
  if (deitada ? w.b.x < w.a.x : w.b.y < w.a.y) lados.reverse();
  const nomes = deitada ? ['esquerdo', 'direito'] : ['de cima', 'de baixo'];
  return lados.map((l, i) => ({ ...l, nome: nomes[i]! }));
}
