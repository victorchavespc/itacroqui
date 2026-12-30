// O que os botões e gestos do editor fazem.
import { acharSimbolo, descricaoPadrao, type Simbolo } from '../biblioteca/biblioteca.ts';
import { AMBIENTE, ambienteDe } from '../desenho/ambiente.ts';
import type { Base, MedidasDoComodo } from '../dominio/bases.ts';
import { montarComodo } from '../dominio/bases.ts';
import { caixaDoConteudo } from '../dominio/caixas.ts';
import {
  achar,
  ajustarDesenhoACota,
  agrupar as agruparNoCroqui,
  ajustarAoDesenho,
  comGrupo,
  conteudoDoComodo,
  definirMedidaDaParede,
  desagrupar as desagruparNoCroqui,
  duplicar as duplicarNoCroqui,
  girarDesenho,
  girarElementos,
  inserir,
  mover,
  novoId,
  numerar as numerarNoCroqui,
  ordenar as ordenarNoCroqui,
  remover,
  semAmarracao,
  tirarNumero as tirarNumeroNoCroqui,
  travar as travarNoCroqui,
  trocar,
} from '../dominio/croqui.ts';
import { acompanhar, afastarNumero, presoPelaAmarracao } from '../dominio/acompanhar.ts';
import { lugaresPossiveis, proximaLetra, referenciasEmOrdem } from '../dominio/amarracao.ts';
import { calibracoesDe, calibrar, fotoDaCota, pontaNaFoto, pontosProximos } from '../dominio/calibracao.ts';
import { dentroDaFoto } from '../dominio/ancoras.ts';
import { encaixarAbertura, encaixarObjeto, type PontoEncaixado } from '../dominio/encaixe.ts';
import { comEtiqueta, descreverObjeto } from '../dominio/etiquetas.ts';
import { comCurva, trocarLinha } from '../dominio/linhas.ts';
import { caixaDosPontos, cantosGirados, distancia, type Ponto, soma } from '../dominio/geometria.ts';
import { desenhoEmEscala, FONTE_PENDENTE, type Medivel, temEscala } from '../dominio/medidas.ts';
import { escreverMedida } from '../dominio/numeros.ts';
import { caixaDaVia, comMedida, eixoPerto, lugaresNaPista, type MedidasDigitadas, montarVia, type ViaPronta } from '../dominio/vias.ts';
import { MARCADOR_MM, NORTE_MM, tamanhoDesenhado } from '../dominio/papel.ts';
import { comprimento, corpoDaParede, prenderNaParede } from '../dominio/paredes.ts';
import {
  type Abertura,
  type Amarracao,
  type CorDeObjeto,
  type Cota,
  type Croqui,
  doTipo,
  type Elemento,
  type Forma,
  type Imagem,
  type Linha,
  type Medida,
  type MedidaDaAmarracao,
  type MedidaDaVia,
  type Parede,
  podeMexer,
  type Referencia,
  type SimboloNoCroqui,
  type Vestigio,
  type Via,
} from '../dominio/tipos.ts';
import { proximoNumero } from '../dominio/vestigios.ts';
import { avisar } from '../comum/avisos.ts';
import { type Amarrando, croquiAtual, desfazer, type EstadoDoEditor, type Ferramenta, gravar, ler, mudar, type Painel, verTudo } from './estado.ts';
import { ateOElemento } from './toque.ts';
import { paraLocal, pxPorMetro, telaLarga } from './vista.ts';

const CALCULADA: Medida = { tipo: 'calculada' };

// ---------------------------------------------------------------- ferramentas e painéis

export function usarFerramenta(ferramenta: Ferramenta): void {
  mudar({ ferramenta, selecao: [], painel: null, inicio: null, alvo: null, guias: [], rascunho: null, varios: false, ultimaParede: null, amarrando: null });
}

export function abrirPainel(painel: Painel | null): void {
  const { ferramenta } = ler();
  mudar({ painel, ...(painel && ferramenta !== 'selecionar' ? { ferramenta: 'selecionar', inicio: null, ultimaParede: null } : {}), ...(painel && painel !== 'editar' && painel !== 'amarrar' ? { selecao: [], varios: false } : {}) });
}

/** Volta ao estado de repouso: nada selecionado, nenhuma ferramenta de desenho. */
export function pronto(): void {
  mudar({ ferramenta: 'selecionar', selecao: [], painel: null, inicio: null, alvo: null, guias: [], rascunho: null, varios: false, ultimaParede: null, amarrando: null });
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
  mudar({ selecao: nova, painel: proximo, amarrando: null });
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
function lugarLivre(croqui: Croqui, p: Ponto, o: { largura: number; altura: number; naVia?: Simbolo['naVia'] } = { largura: 0, altura: 0 }, numero: Ponto | null = null): Ponto {
  const amb = ambienteDe(croqui);
  // O ideal é sobrar espaço para o dedo; depois, caber inteiro; se nem isso der, ao menos o lado menor.
  const [maior, menor] = [Math.max(o.largura, o.altura) / 2, Math.min(o.largura, o.altura) / 2];
  const raios = [Math.max(9 * amb.mm, maior), Math.max(5 * amb.mm, maior), Math.max(5 * amb.mm, menor)];
  const passo = Math.max(6 * amb.mm, menor * 0.6);
  const { folha } = croqui;
  const perto = [p];
  // A pista é comprida e estreita: o lugar livre pode estar mais longe.
  const voltas = o.naVia ? 10 : 6;
  for (let volta = 1; volta <= voltas; volta++) {
    for (let i = 0; i < 4 + volta * 4; i++) {
      const a = (i / (4 + volta * 4)) * 2 * Math.PI;
      perto.push({ x: p.x + Math.cos(a) * passo * volta, y: p.y + Math.sin(a) * passo * volta });
    }
  }
  const dentro = perto.filter((q) => q.x > folha.x && q.y > folha.y && q.x < folha.x + folha.largura && q.y < folha.y + folha.altura);
  // O que é de via fica inteiro na pista, se houver uma por perto.
  const deVia = o.naVia ? lugaresNaPista(doTipo(croqui.elementos, 'via'), dentro, { ...o, naVia: o.naVia }) : [];
  const candidatos = deVia.length > 0 ? deVia : dentro;
  const estorvos = croqui.elementos.filter((e) => e.tipo !== 'imagem' && e.tipo !== 'via');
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
  const { p, giro, largura } = sobreAVia(croqui, s, onde ?? lugarLivre(croqui, centroDaVista(), s));
  const r = { ...p, largura, altura: s.altura, giro };
  const { dx, dy } = ler().encaixe && onde && !s.naVia ? encaixarObjeto(croqui, r, 14 / pxPorMetro(croqui, ler().vista), []) : { dx: 0, dy: 0 };
  const novo: SimboloNoCroqui = { id: novoId(), tipo: 'simbolo', simbolo: s.id, x: p.x + dx, y: p.y + dy, giro, largura, altura: s.altura, espelhar: false, travado: false };
  // Em croqui de trânsito o veículo já entra identificado na legenda.
  const comNome = s.etiqueta && croqui.tipo === 'via' ? comEtiqueta(croqui, novo, s.etiqueta, ambienteDe(croqui)) : novo;
  colocado(inserir(croqui, [comNome]), novo.id);
}

/** Sinalização, veículo e marca comprida entram alinhados com a pista. O Perito gira depois, se for o caso. */
function sobreAVia(croqui: Croqui, s: Simbolo | null, p: Ponto): { p: Ponto; giro: number; largura: number } {
  const eixo = s?.naVia ? eixoPerto(doTipo(croqui.elementos, 'via'), p) : null;
  const largura = s?.largura ?? 0.05;
  if (!eixo) return { p, giro: 0, largura };
  return s?.naVia === 'de-borda-a-borda' ? { p: eixo.ponto, giro: eixo.giro, largura: eixo.largura } : { p, giro: eixo.giro, largura };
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
  const livre = onde ?? lugarLivre(croqui, centroDaVista(), { ...t, ...(s?.naVia ? { naVia: s.naVia } : {}) }, s ? { x: marcadorMm.dx * amb.mm, y: marcadorMm.dy * amb.mm } : null);
  const { p, giro } = sobreAVia(croqui, s, livre);
  // Deitado sobre a via, o símbolo fica mais largo que alto: o número vai para cima dele.
  const c = caixaDosPontos(cantosGirados({ x: 0, y: 0 }, t.largura, t.altura, giro));
  const lado = MARCADOR_MM + 1.4;
  const noAlto = c.largura > c.altura;
  const novo: Vestigio = {
    id: novoId(),
    tipo: 'vestigio',
    numero,
    descricao: s ? descricaoPadrao(s) : `Vestígio ${numero}`,
    simbolo: s?.id ?? null,
    ...p,
    giro,
    ...base,
    espelhar: false,
    marcadorMm: giro === 0 ? marcadorMm : { dx: noAlto ? 0 : c.largura / 2 / amb.mm + lado, dy: noAlto ? -(c.altura / 2 / amb.mm + lado) : 0 },
    medir: s?.medir ?? 'centro',
    travado: false,
  };
  colocado(inserir(croqui, [novo]), novo.id);
}

export function colocarTexto(onde?: Ponto): void {
  const croqui = croquiAtual();
  const p = onde ?? lugarLivre(croqui, centroDaVista());
  const novo: Elemento = { id: novoId(), tipo: 'texto', ...p, giro: 0, texto: 'Texto', tamanho: 'normal', negrito: false, cor: 'preto', travado: false };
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

/** Mais uma via no croqui, abaixo do que já existe. */
export function colocarVia(base: ViaPronta, medidas: MedidasDigitadas): void {
  const croqui = croquiAtual();
  const nova = montarVia(base, medidas, novoId());
  const c = caixaDoConteudo(croqui, ambienteDe(croqui));
  const altura = caixaDaVia(nova);
  const onde = c ? { x: c.x + c.largura / 2, y: c.y + c.altura - altura.y } : { x: 0, y: 0 };
  const primeira = !c && Object.keys(nova.medidas).length > 0;
  const com = inserir(croqui, [{ ...nova, ...onde }]);
  gravar(primeira ? { ...com, emEscala: true } : com, { selecao: [nova.id], painel: telaLarga() ? 'editar' : null, ferramenta: 'selecionar', varios: false });
}

// ---------------------------------------------------------------- desenhar com dois pontos

/** Medida entre dois pontos. Se forem as duas pontas da mesma parede, mostra a medida da própria parede. */
export function criarMedida(a: PontoEncaixado, b: PontoEncaixado): void {
  const croqui = croquiAtual();
  const mesma = a.ancora && a.ancora.id === b.ancora?.id ? achar(croqui, a.ancora.id) : undefined;
  if (mesma?.tipo === 'parede' && [a.ancora!.ponto, b.ancora!.ponto].sort().join() === 'a,b') {
    gravar(trocar<Parede>(croqui, mesma.id, (w) => ({ ...w, mostrarMedida: true })), { selecao: [mesma.id], painel: 'editar', inicio: null, alvo: null });
    return;
  }
  // Dois pontos soltos em cima da imagem são dois pontos da imagem.
  const foto = !a.ancora && !b.ancora ? doTipo(croqui.elementos, 'imagem').find((f) => dentroDaFoto(f, a.ponto) && dentroDaFoto(f, b.ponto)) : undefined;
  const ponta = (p: PontoEncaixado) => (foto ? pontaNaFoto(foto, p.ponto) : p.ancora ? { ...p.ponto, ancora: p.ancora } : { ...p.ponto });
  const nova: Cota = { id: novoId(), tipo: 'cota', a: ponta(a), b: ponta(b), afastamentoMm: 0, medida: CALCULADA, mostrar: true, travado: false };
  gravar(inserir(croqui, [nova]), { selecao: [nova.id], painel: 'editar', inicio: null, alvo: null });
}

export function criarDesenho(ferramenta: Ferramenta, pontos: readonly Ponto[]): Linha | Forma | null {
  const [a, b] = [pontos[0]!, pontos.at(-1)!];
  const estilo = { cor: 'preto', espessura: 'media', tracejada: false, travado: false } as const;
  const linha: Linha = { id: novoId(), tipo: 'linha', pontos: [a, b], livre: false, seta: 'nenhuma', estilo: 'traco', curva: false, ...estilo };
  switch (ferramenta) {
    case 'linha':
      return linha;
    case 'seta':
      return { ...linha, seta: 'fim' };
    case 'seta-curva':
      return distancia(a, b) < 1e-6 ? null : comCurva({ ...linha, seta: 'fim' }, true);
    case 'muro':
    case 'cerca':
    case 'defensa':
    case 'pneu':
    case 'sulco':
      return { ...linha, estilo: ferramenta };
    case 'livre':
      return { ...linha, pontos: [...pontos], livre: true };
  }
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

/** Mais ou menos pontos, reta ou curva. */
export const mudarLinha = (id: string, mudar: (e: Linha) => Linha): void => gravar(trocarLinha(croquiAtual(), id, mudar));

/**
 * O mesmo objeto em outra posição: tombado, com ocupante, com outra luz acesa. Continua no lugar, com o giro e o tamanho
 * que tinha. A descrição da legenda acompanha, a não ser que o Perito já tenha escrito a dele.
 */
export function mudarPosicao(id: string, para: Simbolo): void {
  const croqui = croquiAtual();
  const e = achar(croqui, id);
  const de = e && 'simbolo' in e && e.simbolo ? acharSimbolo(e.simbolo) : undefined;
  if (!de || (e?.tipo !== 'simbolo' && e?.tipo !== 'vestigio')) return;
  const f = Math.max(e.largura, e.altura) / Math.max(de.largura, de.altura);
  // A largura digitada continua valendo quando as duas posições mostram o mesmo lado.
  const mesmoLado = Math.abs(de.largura - para.largura) < 0.02 * de.largura;
  const novo = { ...e, simbolo: para.id, largura: mesmoLado ? e.largura : para.largura * f, altura: para.altura * f };
  gravar(trocar(croqui, id, () => (e.tipo === 'vestigio' ? comDescricaoAtual(e, novo as Vestigio) : (novo as SimboloNoCroqui))));
}

const descricaoAutomatica = (e: Vestigio | SimboloNoCroqui): string => descreverObjeto(acharSimbolo(e.simbolo!), e.cor);

const comDescricaoAtual = (antes: Vestigio, depois: Vestigio): Vestigio =>
  antes.simbolo !== null && antes.descricao === descricaoAutomatica(antes) ? { ...depois, descricao: descricaoAutomatica(depois) } : depois;

export function pintar(id: string, cor: CorDeObjeto | undefined): void {
  gravar(
    trocar<Vestigio | SimboloNoCroqui>(croquiAtual(), id, (e) => {
      const { cor: _, ...sem } = e;
      const novo = (cor ? { ...sem, cor } : sem) as typeof e;
      return e.tipo === 'vestigio' ? comDescricaoAtual(e, novo as Vestigio) : novo;
    }),
  );
}

export function escreverNoSimbolo(id: string, texto: string): void {
  gravar(
    trocar<Vestigio | SimboloNoCroqui>(croquiAtual(), id, (e) => {
      const { escrito: _, ...sem } = e;
      return (texto ? { ...sem, escrito: texto } : sem) as typeof e;
    }),
  );
}

export function etiquetar(id: string, ligar: boolean): void {
  const croqui = croquiAtual();
  gravar(
    trocar<SimboloNoCroqui>(croqui, id, (e) => {
      if (ligar) return comEtiqueta(croqui, e, acharSimbolo(e.simbolo)?.etiqueta ?? 'P', ambienteDe(croqui));
      const { etiqueta: _, ...sem } = e;
      return sem;
    }),
  );
}

export function mudarGrade(campos: Partial<Croqui['grade']>): void {
  const croqui = croquiAtual();
  gravar({ ...croqui, grade: { ...croqui.grade, ...campos } });
}

export function girarTudo(graus: number): void {
  const croqui = croquiAtual();
  const girado = girarDesenho(croqui, graus);
  if (!girado) return avisar({ texto: 'Há vestígio amarrado pela horizontal do croqui. Girar o desenho mudaria o lugar dele.', erro: true });
  gravar(ajustarAoDesenho(girado, AMBIENTE));
}

export function limparTudo(): void {
  const croqui = croquiAtual();
  if (croqui.elementos.length === 0) return avisar({ texto: 'O desenho já está vazio.' });
  gravar({ ...croqui, elementos: [], emEscala: false }, { selecao: [], painel: null, varios: false });
  avisar({ texto: 'Apaguei tudo.', acao: { nome: 'Desfazer', fazer: desfazer } });
}

const naSelecao = () => ler().selecao;

const lista = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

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
  const amarrados = doTipo(croqui.elementos, 'vestigio').filter((v) => !alvos.includes(v.id) && v.amarracao?.refs.some((r) => alvos.includes(r)));
  gravar(remover(croqui, alvos), { selecao: [], painel: null, varios: false });
  if (amarrados.length === 0) return;
  const numeros = lista.format(amarrados.map((v) => String(v.numero)));
  avisar({
    texto: amarrados.length === 1 ? `O vestígio ${numeros} perdeu a amarração: ela partia desse ponto.` : `Os vestígios ${numeros} perderam a amarração: ela partia desse ponto.`,
    acao: { nome: 'Desfazer', fazer: desfazer },
  });
}

export function duplicar(): void {
  const croqui = croquiAtual();
  const passo = 6 * ambienteDe(croqui).mm;
  const { croqui: novo, novos } = duplicarNoCroqui(croqui, naSelecao(), { x: passo, y: passo });
  const medidos = croqui.elementos.some((e) => 'medida' in e && e.medida.tipo !== 'calculada' && naSelecao().includes(e.id));
  gravar(novo, { selecao: novos });
  if (!medidos) return;
  const perdeuEscala = temEscala(croqui) && !temEscala(croquiAtual());
  if (!perdeuEscala) avisar({ texto: 'A cópia vem sem medida: a digitada vale só para o original.' });
  else avisar({ texto: 'A cópia vem sem medida. Digite as dela para voltar a ter escala.', acao: { nome: 'Ver', fazer: () => mudar({ painel: 'escala', selecao: [] }) } });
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
  } else if (e?.tipo === 'cota') {
    const com = trocar<Cota>(croqui, id, (c) => ({ ...c, medida }));
    if (medida.tipo === 'calculada' || !calibraSozinha(com, id)) return gravar(com);
    gravar({ ...calibrar(com, id, medida.valor), emEscala: true }, { ferramenta: 'selecionar' });
    // Em metros a imagem mudou de tamanho; na tela ela continua onde estava.
    verTudo(false);
  }
}

/** Esta é a única medida digitada sobre a imagem? Então é ela que diz o tamanho da imagem. */
export function calibraSozinha(croqui: Croqui, id: string): boolean {
  const c = achar(croqui, id);
  const foto = c?.tipo === 'cota' ? fotoDaCota(croqui.elementos, c) : undefined;
  return !!foto && !foto.perspectiva && calibracoesDe(croqui.elementos, foto).every((x) => x.id === id);
}

export function definirMedidaDaVia(id: string, campo: MedidaDaVia, medida: Medida): void {
  const croqui = croquiAtual();
  const v = achar(croqui, id);
  if (v?.tipo !== 'via') return;
  const nova = comMedida(v, campo, medida);
  if (medida.tipo === 'calculada') {
    const { [campo]: _, ...outras } = nova.medidas;
    gravar(trocar<Via>(croqui, id, () => ({ ...nova, medidas: outras })));
  } else gravar(trocar<Via>(croqui, id, () => nova));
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
  // Dois pontos na imagem sem a distância real não dizem nada.
  const vazia = e?.tipo === 'cota' && e.medida.tipo === 'calculada' && !temEscala(croqui);
  if (vazia) {
    gravar(remover(croqui, [e.id]), { selecao: [], painel: null });
    avisar({ texto: 'Medida descartada. Sem escala, só aparece o número que você digitar.' });
    return;
  }
  if (ferramenta === 'calibrar' || (e?.tipo === 'cota' && fotoDaCota(croqui.elementos, e))) return pronto();
  mudar({ painel: null, amarrando: null, ...(ferramenta === 'medida' ? { selecao: [] } : {}) });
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

// ---------------------------------------------------------------- calibrar a imagem

const imagens = (croqui: Croqui): Imagem[] => doTipo(croqui.elementos, 'imagem');

export function comecarCalibracao(): void {
  const fotos = imagens(croquiAtual());
  if (fotos.length === 0) return avisar({ texto: 'Este croqui não tem foto ou planta.' });
  if (fotos.every((f) => f.perspectiva)) {
    return avisar({ texto: 'Foto em perspectiva não pode ser calibrada: a distância muda com a profundidade. O croqui fica sem escala.' });
  }
  usarFerramenta('calibrar');
}

/** Os dois pontos marcados na imagem viram uma medida, à espera da distância real. */
export function marcarCalibracao(a: Ponto, b: Ponto): void {
  const croqui = croquiAtual();
  const foto = imagens(croqui).find((f) => !f.perspectiva && dentroDaFoto(f, a) && dentroDaFoto(f, b));
  if (!foto) {
    mudar({ inicio: null });
    return avisar({ texto: 'Marque os dois pontos dentro da imagem.', erro: true });
  }
  const nova: Cota = { id: novoId(), tipo: 'cota', a: pontaNaFoto(foto, a), b: pontaNaFoto(foto, b), afastamentoMm: 0, medida: CALCULADA, mostrar: true, travado: false };
  gravar(inserir(croqui, [nova]), { selecao: [nova.id], painel: 'editar', inicio: null, alvo: null });
  if (pontosProximos(foto, a, b)) avisar({ texto: 'Os dois pontos estão perto um do outro. Com pontos mais afastados o erro é menor.' });
}

/** Foto em perspectiva: a medida digitada sobre ela continua escrita, mas não dá escala. */
export function definirPerspectiva(perspectiva: boolean): void {
  const croqui = croquiAtual();
  gravar({ ...croqui, elementos: croqui.elementos.map((e) => (e.tipo === 'imagem' ? { ...e, perspectiva } : e)) });
}

// ---------------------------------------------------------------- pontos fixos

/** Como o Perito provavelmente vai chamar o lugar. Ele muda se quiser. */
function nomeDoLugar(croqui: Croqui, p: PontoEncaixado, letra: string): string {
  const e = p.ancora ? achar(croqui, p.ancora.id) : undefined;
  switch (e?.tipo) {
    case 'parede':
      return p.tipo === 'ponto' ? 'Canto da parede' : 'Parede';
    case 'via':
      return e.beira === 'calcada' ? 'Meio-fio' : 'Borda da pista';
    case 'abertura':
    case 'simbolo':
      return acharSimbolo(e.simbolo)?.nome ?? `Ponto fixo ${letra}`;
    default:
      return `Ponto fixo ${letra}`;
  }
}

/** Lado em que a letra atrapalha menos. */
function ladoLivre(croqui: Croqui, p: Ponto): { dx: number; dy: number } {
  const amb = ambienteDe(croqui);
  const outros = croqui.elementos.filter((e) => e.tipo !== 'imagem' && e.tipo !== 'via');
  const lados = [-135, -45, 135, 45, -90, 90, 180, 0].map((g) => ({ dx: 5.5 * Math.cos((g * Math.PI) / 180), dy: 5.5 * Math.sin((g * Math.PI) / 180) }));
  const folga = (l: { dx: number; dy: number }) => {
    const q = { x: p.x + l.dx * amb.mm, y: p.y + l.dy * amb.mm };
    return Math.min(9 * amb.mm, ...outros.map((e) => ateOElemento(croqui, e, q, amb)));
  };
  return lados.reduce((m, l) => (folga(l) > folga(m) + 0.3 * amb.mm ? l : m));
}

export function marcarPontoFixo(p: PontoEncaixado): void {
  const croqui = croquiAtual();
  const { amarrando } = ler();
  const existente = p.ancora ? achar(croqui, p.ancora.id) : undefined;
  let id = existente?.tipo === 'referencia' ? existente.id : null;
  let novo = croqui;
  if (!id) {
    const letra = proximaLetra(croqui.elementos);
    const r: Referencia = {
      id: novoId(),
      tipo: 'referencia',
      letra,
      descricao: nomeDoLugar(croqui, p, letra),
      ...p.ponto,
      ...(p.ancora ? { ancora: p.ancora } : {}),
      marcadorMm: ladoLivre(croqui, p.ponto),
      travado: false,
    };
    id = r.id;
    novo = inserir(croqui, [r]);
  }
  if (!amarrando || amarrando.marcando === null || !achar(croqui, amarrando.id)) {
    gravar(novo, { selecao: [id], ferramenta: 'selecionar', painel: 'editar', inicio: null, alvo: null, amarrando: null });
    return;
  }
  const refs: Amarrando['refs'] = [...amarrando.refs];
  refs[amarrando.marcando] = id;
  // O mesmo ponto não serve para as duas distâncias.
  if (refs[0] === refs[1]) refs[amarrando.marcando === 0 ? 1 : 0] = null;
  gravar(novo, { selecao: [amarrando.id], ferramenta: 'selecionar', painel: 'amarrar', inicio: null, alvo: null });
  mudarAmarracao({ refs, marcando: null });
}

// ---------------------------------------------------------------- amarração

/** Pontos fixos usados por último: quem amarra vários vestígios costuma medir todos dos mesmos dois pontos. */
let ultimosPontos: Amarrando['refs'] = [null, null];

export function abrirAmarracao(id: string): void {
  const croqui = croquiAtual();
  const v = achar(croqui, id);
  if (v?.tipo !== 'vestigio') return;
  const am = v.amarracao;
  const existe = (r: string | null) => (r && achar(croqui, r)?.tipo === 'referencia' ? r : null);
  const todos = referenciasEmOrdem(croqui.elementos).map((r) => r.id);
  const lembrados = ultimosPontos.map(existe) as Amarrando['refs'];
  const refs: Amarrando['refs'] = lembrados[0] ? lembrados : [todos[0] ?? null, todos[1] ?? null];
  const [m1, m2] = am?.medidas ?? [];
  const lida = (m: MedidaDaAmarracao | undefined) => (m ? { valor: m.valor, casas: m.casas } : null);
  mudar({
    selecao: [id],
    ferramenta: 'selecionar',
    painel: 'amarrar',
    varios: false,
    amarrando: {
      id,
      tipo: am?.tipo ?? 'triangulacao',
      refs: am ? [am.refs[0] ?? null, am.refs[1] ?? null] : refs,
      medidas: [lida(m1), lida(m2)],
      origem: m1?.tipo ?? 'aferida',
      fonte: m1?.tipo === 'informada' ? m1.fonte : '',
      ponto: am?.ponto ?? 'c',
      marcando: null,
    },
  });
}

/** A amarração preenchida, ou null enquanto falta alguma coisa. */
function amarracaoPronta(a: Amarrando, posicao: number | null): Amarracao | null {
  const [m1, m2] = a.medidas;
  const refs = (a.tipo === 'triangulacao' ? a.refs : a.refs.slice(0, 1)) as (string | null)[];
  if (!m1 || !m2 || refs.some((r) => !r) || (refs.length === 2 && refs[0] === refs[1])) return null;
  const medida = (m: { valor: number; casas: number }): MedidaDaAmarracao =>
    a.origem === 'informada' ? { tipo: 'informada', ...m, fonte: a.fonte.trim() || FONTE_PENDENTE } : { tipo: 'aferida', ...m };
  return { tipo: a.tipo, refs: refs as string[], medidas: [medida(m1), medida(m2)], posicao, ponto: a.ponto };
}

/** Muda o que está preenchido. Assim que estiver completo, vale; incompleto, o vestígio fica sem amarração. */
export function mudarAmarracao(campos: Partial<Amarrando>): void {
  const antes = ler().amarrando;
  const croqui = croquiAtual();
  const v = antes ? achar(croqui, antes.id) : undefined;
  if (!antes || v?.tipo !== 'vestigio') return;
  const amarrando = { ...antes, ...campos };
  if (campos.refs) ultimosPontos = campos.refs;
  // Com outros pontos fixos, o lugar escolhido antes não quer dizer nada.
  const mesmoLado = antes.tipo === amarrando.tipo && antes.refs[0] === amarrando.refs[0] && antes.refs[1] === amarrando.refs[1];
  const amarracao = amarracaoPronta(amarrando, mesmoLado ? (v.amarracao?.posicao ?? null) : null);
  if (amarracao) ultimosPontos = amarrando.refs;
  mudar({ amarrando });
  if (JSON.stringify(amarracao) === JSON.stringify(v.amarracao ?? null)) return;
  if (amarracao) amarrarCom(croqui, v.id, () => amarracao);
  else gravar(trocar<Vestigio>(croqui, v.id, semAmarracao));
}

function amarrarCom(croqui: Croqui, id: string, amarracao: (v: Vestigio) => Amarracao | undefined): void {
  const novo = acompanhar(
    trocar<Vestigio>(croqui, id, (v) => {
      const am = amarracao(v);
      return am ? { ...v, amarracao: am } : v;
    }),
  );
  gravar(presoPelaAmarracao(novo, achar(novo, id)!) ? afastarNumero(novo, id, ambienteDe(novo).mm) : novo);
}

export function desamarrar(): void {
  const a = ler().amarrando;
  if (!a) return;
  const croqui = croquiAtual();
  gravar(trocar<Vestigio>(croqui, a.id, semAmarracao), { painel: telaLarga() ? 'editar' : null, amarrando: null });
}

/** Lugares possíveis do vestígio que está sendo amarrado, enquanto houver o que escolher. */
export function lugaresParaEscolher(e: EstadoDoEditor): { lugares: Ponto[]; escolhido: number | null; vestigio: Vestigio } | null {
  const croqui = e.rascunho ?? e.croqui;
  const v = e.painel === 'amarrar' && croqui && e.selecao.length === 1 ? achar(croqui, e.selecao[0]!) : undefined;
  if (!croqui || v?.tipo !== 'vestigio' || !v.amarracao || !desenhoEmEscala(croqui)) return null;
  const lugares = lugaresPossiveis(croqui.elementos, v.amarracao);
  return Array.isArray(lugares) && lugares.length > 1 ? { lugares, escolhido: v.amarracao.posicao, vestigio: v } : null;
}

export function escolherLugar(posicao: number): void {
  const { amarrando } = ler();
  if (!amarrando) return;
  amarrarCom(croquiAtual(), amarrando.id, (v) => v.amarracao && { ...v.amarracao, posicao });
}

// ---------------------------------------------------------------- numerar um objeto

/** Um veículo, por exemplo, passa a ter número, entra na legenda e pode ser amarrado. */
export function numerar(id: string): void {
  const croqui = croquiAtual();
  const e = achar(croqui, id);
  if (e?.tipo !== 'simbolo') return;
  const s = acharSimbolo(e.simbolo);
  // O número fica ao lado, e não em cima do objeto.
  const { mm } = ambienteDe(croqui);
  const c = caixaDosPontos(cantosGirados({ x: 0, y: 0 }, e.largura, e.altura, e.giro));
  const marcadorMm = { dx: c.largura / 2 / mm + MARCADOR_MM + 1.4, dy: 0 };
  gravar(numerarNoCroqui(croqui, id, { descricao: s ? descreverObjeto(s, e.cor) : 'Objeto', medir: s?.medir ?? 'centro', marcadorMm }));
}

export const tirarNumero = (id: string): void => gravar(tirarNumeroNoCroqui(croquiAtual(), id));
