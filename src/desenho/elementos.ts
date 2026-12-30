// Desenha cada tipo de elemento do croqui.
import { acharSimbolo } from '../biblioteca/biblioteca.ts';
import { ligacoes, pontoMedido } from '../dominio/amarracao.ts';
import { caixaDoElemento, cantosDoNorte, cantosDoObjeto, medidasMostradas } from '../dominio/caixas.ts';
import { LARGURA_MM } from '../dominio/escala.ts';
import { cantosGirados, dentroDoPoligono, direcao, distancia, distanciaAoSegmento, esquerda, girar, grausDe, meio, type Ponto, soma, sub, vezes } from '../dominio/geometria.ts';
import { ladoDesenhado } from '../dominio/grade.ts';
import { aoLongo, caminhoDaLinha, larguraDaLinha, paralela } from '../dominio/linhas.ts';
import { fontesInformadas, medidaNoDesenho, mostraAmarracao, temEscala, textoDaMedida } from '../dominio/medidas.ts';
import {
  AMARRACAO_TEXTO_MM,
  caixaDaLetra,
  centroDaEtiqueta,
  centroDoMarcador,
  COTA_TEXTO_MM,
  type DesenhoDaCota,
  desenhoDaCota,
  desenhoDaCotaDaParede,
  ENTRELINHA,
  ETIQUETA_MM,
  grausLegiveis,
  larguraDaEtiqueta,
  LETRA_MM,
  LINHA_MM,
  MARCADOR_MM,
  medidasDoTexto,
  NORTE_MM,
  tamanhoDesenhado,
  TRACO_FINO_MM,
  TRACO_MM,
} from '../dominio/papel.ts';
import { corpoDaParede, paraFora, pontoNaParede, quinas, sentido } from '../dominio/paredes.ts';
import {
  type Abertura,
  CAMADAS,
  CAMADA_DO_TIPO,
  type Cota,
  type Croqui,
  doTipo,
  type Elemento,
  type Forma,
  type Imagem,
  type Linha,
  type Medida,
  type Norte,
  type Parede,
  type Referencia,
  type SimboloNoCroqui,
  type Texto,
  type Vestigio,
  type Via,
} from '../dominio/tipos.ts';
import { desenhoDaVia } from '../dominio/vias.ts';
import { AMARELO, COR_DA_AMARRACAO, COR_DA_LINHA, COR_DA_PAREDE, TINTA } from './cores.ts';
import { imagemAberta } from './imagens.ts';
import { type Pincel, POR_MM } from './pincel.ts';
import { desenharSimbolo } from './simbolos.ts';
import { desenharGrade, desenharVias, pontaDeSeta } from './vias.ts';

/** Tudo o que está nas camadas visíveis, na ordem de baixo para cima. */
export function desenharElementos(pincel: Pincel, croqui: Croqui): void {
  // Na tela o quadriculado é um apoio; na imagem ele só sai quando o Perito pede.
  const comGrade = pincel.edicao ? croqui.grade.mostrar : croqui.saida.grade;
  for (const camada of CAMADAS) {
    if (camada === 'paredes' && comGrade) desenharGrade(pincel, ladoDesenhado(croqui), LARGURA_MM, croqui.folha.altura / pincel.amb.mm);
    if (!croqui.camadas[camada].visivel) continue;
    const elementos = croqui.elementos.filter((e) => CAMADA_DO_TIPO[e.tipo] === camada);
    if (camada === 'paredes') {
      desenharParedes(pincel, elementos);
      continue;
    }
    // A linha de chamada passa por baixo do símbolo; o número fica por cima de tudo.
    if (camada === 'vestigios') for (const v of doTipo(elementos, 'vestigio')) desenharChamada(pincel, v);
    for (const e of elementos) desenharElemento(pincel, croqui, e);
    // As vias ficam por cima da foto: servem para traçar o que se vê nela.
    if (camada === 'base') desenharVias(pincel, doTipo(elementos, 'via'));
    if (camada === 'medidas') {
      for (const w of doTipo(croqui.elementos, 'parede')) desenharCotaDaParede(pincel, croqui, w);
      for (const v of doTipo(croqui.elementos, 'via')) desenharMedidasDaVia(pincel, croqui, v);
      for (const v of doTipo(croqui.elementos, 'vestigio')) desenharAmarracao(pincel, croqui, v);
    }
  }
  if (croqui.camadas.medidas.visivel) {
    // As distâncias ficam por cima dos símbolos, senão uma marca comprida as cobriria.
    for (const v of doTipo(croqui.elementos, 'vestigio')) escreverAmarracao(pincel, croqui, v);
    for (const r of doTipo(croqui.elementos, 'referencia')) desenharReferencia(pincel, r);
  }
  if (croqui.camadas.objetos.visivel) for (const s of doTipo(croqui.elementos, 'simbolo')) desenharEtiqueta(pincel, s);
  if (!croqui.camadas.vestigios.visivel) return;
  for (const v of doTipo(croqui.elementos, 'vestigio')) {
    const { x, y } = pincel.p(centroDoMarcador(v, pincel.amb.mm));
    desenharNumero(pincel, v.numero, x, y, MARCADOR_MM);
  }
}

function desenharElemento(pincel: Pincel, croqui: Croqui, e: Elemento): void {
  switch (e.tipo) {
    case 'imagem':
      return desenharFoto(pincel, e);
    case 'simbolo':
    case 'vestigio':
      return desenharObjeto(pincel, e);
    case 'linha':
      return desenharLinha(pincel, e);
    case 'forma':
      return desenharForma(pincel, e);
    case 'cota': {
      // A medida escondida continua à vista no editor, mais clara, para poder ser corrigida.
      if (!e.mostrar && !pincel.edicao) return;
      pincel.ctx.globalAlpha = e.mostrar ? 1 : 0.45;
      // A linha que chega num vestígio termina nele, sem o traço inclinado por cima do desenho.
      const noVestigio = (p: Cota['a']) => croqui.elementos.some((x) => x.id === p.ancora?.id && x.tipo === 'vestigio');
      const d = desenhoDaCota(e, pincel.amb.mm);
      const pontas = [...(noVestigio(e.a) ? [] : [d.p]), ...(noVestigio(e.b) ? [] : [d.q])];
      desenharCota(pincel, croqui, d, e.medida, medidaNoDesenho(e), pontas);
      pincel.ctx.globalAlpha = 1;
      return;
    }
    case 'texto':
      return desenharTexto(pincel, e);
    case 'norte':
      return desenharNorte(pincel, e);
    // Desenhados em conjunto com os outros do mesmo tipo.
    case 'parede':
    case 'abertura':
    case 'via':
    case 'referencia':
      return;
  }
}

// ---------------------------------------------------------------- paredes, portas e janelas

/** Um pedaço avança sobre o outro, para não aparecer um fio na emenda. */
const EMENDA_MM = 0.16;

function desenharParedes(pincel: Pincel, elementos: readonly Elemento[]): void {
  const { ctx } = pincel;
  const paredes = doTipo(elementos, 'parede');
  if (paredes.length === 0) return;
  const cor = pincel.estilo === 'realista' ? '#8c857a' : COR_DA_PAREDE;
  // Contorno de todas primeiro e preenchimento depois: as emendas desaparecem.
  ctx.beginPath();
  for (const w of paredes) pincel.caminho(corpoDaParede(w), true);
  for (const q of quinas(paredes)) pincel.caminho(q, true);
  pincel.contornar(TRACO_FINO_MM * 2 + EMENDA_MM, TINTA);
  // Cada pedaço é preenchido sozinho, porque uns seguem o sentido horário e outros não.
  for (const pedaco of [...paredes.map(corpoDaParede), ...quinas(paredes)]) {
    ctx.beginPath();
    pincel.caminho(pedaco, true);
    pincel.preencher(cor);
    pincel.contornar(EMENDA_MM, cor);
  }
  for (const o of doTipo(elementos, 'abertura')) {
    const w = paredes.find((p) => p.id === o.parede);
    if (w) desenharAbertura(pincel, w, o);
  }
}

function desenharAbertura(pincel: Pincel, w: Parede, o: Abertura): void {
  const { ctx, k } = pincel;
  const d = sentido(w);
  const fora = paraFora(w);
  const a = pontoNaParede(w, o.posicao - o.largura / 2);
  const b = pontoNaParede(w, o.posicao + o.largura / 2);
  // Passa um pouco do contorno, para não sobrar um fio na soleira.
  const folga = vezes(fora, ((TRACO_FINO_MM + EMENDA_MM * 2.5) * POR_MM) / k);
  const externo = vezes(fora, w.espessura);
  ctx.beginPath();
  pincel.caminho([sub(a, folga), sub(b, folga), soma(soma(b, externo), folga), soma(soma(a, externo), folga)], true);
  pincel.preencher('#fff');
  ctx.beginPath();
  for (const p of [a, b]) pincel.caminho([p, soma(p, externo)]);
  pincel.contornar(TRACO_MM);

  const simbolo = acharSimbolo(o.simbolo);
  const largura = o.largura * k;
  const dentro = vezes(fora, -1);
  const naParede = simbolo?.encaixe !== 'porta';
  const altura = naParede ? w.espessura * k : (o.largura * (simbolo?.altura ?? 1) * k) / (simbolo?.largura ?? 1);
  // Origem no canto do vão, com x ao longo da parede e y para o lado em que a porta abre.
  const inicio = o.espelhar ? b : a;
  const ex = o.espelhar ? vezes(d, -1) : d;
  const ey = naParede || !o.paraFora ? dentro : fora;
  const origem = pincel.p(naParede || o.paraFora ? soma(inicio, externo) : inicio);
  const matriz = new DOMMatrix([ex.x, ex.y, ey.x, ey.y, origem.x, origem.y]);
  desenharSimbolo(pincel, o.simbolo, largura, altura, matriz);
}

// ---------------------------------------------------------------- objetos

function desenharObjeto(pincel: Pincel, e: SimboloNoCroqui | Vestigio): void {
  if (e.simbolo === null) return;
  const t = tamanhoDesenhado(e, pincel.amb);
  const largura = t.largura * pincel.k;
  const altura = t.altura * pincel.k;
  const c = pincel.p(e);
  const matriz = new DOMMatrix()
    .translate(c.x, c.y)
    .rotate(e.giro)
    .scale(e.espelhar ? -1 : 1, 1)
    .translate(-largura / 2, -altura / 2);
  desenharSimbolo(pincel, e.simbolo, largura, altura, matriz, e);
}

/** Etiqueta de um objeto, como V1. Tem fundo branco: é lida sobre a lataria de qualquer cor. */
function desenharEtiqueta(pincel: Pincel, e: SimboloNoCroqui): void {
  if (!e.etiqueta) return;
  const centro = centroDaEtiqueta(e, e.etiqueta, pincel.amb.mm);
  const cantos = cantosDoObjeto(e, pincel.amb);
  // Longe do objeto, uma linha diz de quem ela é.
  if (!dentroDoPoligono(centro, cantos) && Math.min(...cantos.map((c, i) => distanciaAoSegmento(centro, c, cantos[(i + 1) % 4]!))) > 5.5 * pincel.amb.mm) {
    pincel.ctx.beginPath();
    pincel.caminho([e, centro]);
    pincel.contornar(TRACO_FINO_MM * 1.2);
  }
  const { x, y } = pincel.p(centro);
  escreverEtiqueta(pincel, e.etiqueta.texto, x, y);
}

/** A mesma etiqueta no desenho e na legenda. */
export function escreverEtiqueta(pincel: Pincel, texto: string, x: number, y: number): void {
  const { ctx } = pincel;
  const [l, h, r] = [larguraDaEtiqueta(texto, pincel.amb) * POR_MM, ETIQUETA_MM.altura * POR_MM, 1.1 * POR_MM];
  ctx.beginPath();
  ctx.moveTo(x - l / 2 + r, y - h / 2);
  for (const [cx, cy, dx, dy] of [[1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1], [-1, -1, 1, 0]] as const) {
    const [px, py] = [x + (cx * l) / 2, y + (cy * h) / 2];
    ctx.arcTo(px, py, px + dx * r, py + dy * r, r);
  }
  ctx.closePath();
  pincel.preencher('#fff');
  pincel.contornar(TRACO_MM);
  pincel.texto(texto, x, y + ETIQUETA_MM.texto * 0.35 * POR_MM, { tamanhoMm: ETIQUETA_MM.texto, peso: 700, alinhar: 'center' });
}

/** Linha entre o número e o vestígio, quando o número está afastado. */
function desenharChamada(pincel: Pincel, v: Vestigio): void {
  const { ctx, amb } = pincel;
  const centro = centroDoMarcador(v, amb.mm);
  const m = pincel.p(centro);
  const alvo = pincel.p(v);
  const raio = MARCADOR_MM * POR_MM;
  const longe = distancia(m, alvo);
  if (longe <= raio + 0.4 * POR_MM) return;
  const u = direcao(m, alvo);
  const fim = v.simbolo === null ? longe : ateABorda(pincel, v, centro);
  if (fim > raio + 0.8 * POR_MM) {
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(m.x + u.x * fim, m.y + u.y * fim);
    pincel.contornar(TRACO_FINO_MM * 1.2);
  }
  if (v.simbolo === null) {
    ctx.beginPath();
    ctx.arc(alvo.x, alvo.y, 0.75 * POR_MM, 0, Math.PI * 2);
    pincel.preencher(TINTA);
  }
}

/** Do centro do marcador até a primeira borda do símbolo, em unidades de papel. */
function ateABorda(pincel: Pincel, v: Vestigio, de: Ponto): number {
  const cantos = cantosDoObjeto(v, pincel.amb);
  const total = distancia(de, v);
  const u = direcao(de, v);
  for (let d = 0; d < total; d += 0.25 * pincel.amb.mm) {
    const p = soma(de, vezes(u, d));
    if (cantos.some((c, i) => distanciaAoSegmento(p, c, cantos[(i + 1) % 4]!) < 0.3 * pincel.amb.mm)) return d * pincel.k;
  }
  return total * pincel.k;
}

/** Círculo com o número do vestígio, igual no desenho e na legenda. */
export function desenharNumero(pincel: Pincel, numero: number, x: number, y: number, raioMm: number): void {
  const { ctx } = pincel;
  ctx.beginPath();
  ctx.arc(x, y, raioMm * POR_MM, 0, Math.PI * 2);
  pincel.preencher(AMARELO);
  pincel.contornar(TRACO_MM);
  const digitos = String(numero).length;
  const tamanhoMm = raioMm * (digitos === 1 ? 1.32 : digitos === 2 ? 1.16 : 0.9);
  pincel.texto(String(numero), x, y + tamanhoMm * 0.35 * POR_MM, { tamanhoMm, peso: 700, alinhar: 'center' });
}

function desenharFoto(pincel: Pincel, e: Imagem): void {
  const { ctx, k } = pincel;
  const img = imagemAberta(e.imagem, pincel.pretoBranco);
  pincel.em(e, e.giro, () => {
    const [l, h] = [e.largura * k, e.altura * k];
    if (img) {
      ctx.globalAlpha = e.opacidade;
      ctx.drawImage(img, -l / 2, -h / 2, l, h);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#eceeec';
      ctx.fillRect(-l / 2, -h / 2, l, h);
    }
  });
}

// ---------------------------------------------------------------- desenhos livres

const TRACEJADO = [2.4, 1.6];

function desenharLinha(pincel: Pincel, e: Linha): void {
  if (e.estilo !== 'traco') return desenharLinhaDoLocal(pincel, e);
  const { ctx } = pincel;
  const pontos = (e.livre ? e.pontos : pincel.dobrar(caminhoDaLinha(e), false)).map((p) => pincel.p(p));
  const cor = COR_DA_LINHA[e.cor];
  const espessura = LINHA_MM[e.espessura];
  const ponta = (3.2 + espessura * 2.2) * POR_MM;
  const [primeiro, ultimo] = [pontos[0]!, pontos.at(-1)!];
  // A linha termina no meio da ponta da seta, para não aparecer além dela.
  let corpo = [...pontos];
  if (e.seta !== 'nenhuma') corpo = encurtar(corpo, ponta * 0.6);
  if (e.seta === 'ambas') corpo = encurtar(corpo.reverse(), ponta * 0.6).reverse();

  ctx.beginPath();
  ctx.moveTo(corpo[0]!.x, corpo[0]!.y);
  if (e.livre && corpo.length > 2) {
    for (let i = 1; i < corpo.length - 1; i++) {
      const m = meio(corpo[i]!, corpo[i + 1]!);
      ctx.quadraticCurveTo(corpo[i]!.x, corpo[i]!.y, m.x, m.y);
    }
    ctx.lineTo(corpo.at(-1)!.x, corpo.at(-1)!.y);
  } else {
    for (const p of corpo.slice(1)) ctx.lineTo(p.x, p.y);
  }
  pincel.contornar(espessura, cor, e.tracejada ? TRACEJADO : []);

  const seta = (de: Ponto, em: Ponto) => {
    const u = direcao(de, em);
    const base = sub(em, vezes(u, ponta));
    const lado = vezes({ x: -u.y, y: u.x }, ponta * 0.36);
    ctx.beginPath();
    ctx.moveTo(em.x, em.y);
    ctx.lineTo(base.x + lado.x, base.y + lado.y);
    ctx.lineTo(base.x - lado.x, base.y - lado.y);
    ctx.closePath();
    pincel.preencher(cor);
  };
  if (e.seta !== 'nenhuma') seta(vizinho(pontos, 'fim', ponta), ultimo);
  if (e.seta === 'ambas') seta(vizinho(pontos, 'inicio', ponta), primeiro);
}

/** Tira um pedaço do fim do caminho, sem sumir com ele. */
function encurtar(pontos: readonly Ponto[], quanto: number): Ponto[] {
  const lista = [...pontos];
  let falta = quanto;
  while (lista.length > 1) {
    const [a, b] = [lista.at(-2)!, lista.at(-1)!];
    const d = distancia(a, b);
    if (d > falta || lista.length === 2) {
      lista[lista.length - 1] = d > 0 ? sub(b, vezes(direcao(a, b), Math.min(falta, d))) : b;
      break;
    }
    falta -= d;
    lista.pop();
  }
  return lista;
}

/** Ponto do traço a uma certa distância da ponta: dá a direção da seta mesmo em traço à mão livre. */
function vizinho(pontos: readonly Ponto[], lado: 'inicio' | 'fim', longe: number): Ponto {
  const lista = lado === 'fim' ? [...pontos].reverse() : pontos;
  return lista.find((p) => distancia(p, lista[0]!) >= longe) ?? lista.at(-1)!;
}

/** Muro, cerca, defensa, marca de pneu e sulco: têm a largura do local e um desenho próprio. */
function desenharLinhaDoLocal(pincel: Pincel, e: Linha): void {
  const { ctx, amb } = pincel;
  const { mm } = amb;
  const caminho = caminhoDaLinha(e);
  const real = pincel.estilo === 'realista';
  const largura = larguraDaLinha(e, mm);
  const tracar = (linhas: readonly (readonly Ponto[])[], espessura: number, cor: string = TINTA) => {
    ctx.beginPath();
    for (const l of linhas) pincel.caminho(l);
    pincel.contornar(espessura, cor);
  };
  const faixa = (d: number) => {
    ctx.beginPath();
    pincel.caminho([...paralela(caminho, d / 2), ...paralela(caminho, -d / 2).reverse()], true);
  };
  switch (e.estilo) {
    case 'muro':
      faixa(largura);
      pincel.preencher(real ? '#b8a48b' : '#c9cccb');
      pincel.contornar(TRACO_FINO_MM * 1.5);
      // Juntas dos blocos.
      tracar(aoLongo(caminho, Math.max(0.6, 3.2 * mm)).slice(1, -1).map(({ ponto, direcao: u }) => [soma(ponto, vezes(esquerda(u), largura / 2)), sub(ponto, vezes(esquerda(u), largura / 2))]), TRACO_FINO_MM * 0.8);
      return;
    case 'cerca': {
      tracar([caminho], TRACO_FINO_MM * 1.2, real ? '#5b5148' : TINTA);
      const x = largura / 2;
      const marcas = aoLongo(caminho, Math.max(2, 5 * mm));
      // Moirões cheios e, entre eles, um X, como em planta topográfica.
      tracar(
        marcas.slice(0, -1).flatMap(({ ponto, direcao: u }, i) => {
          const c = meio(ponto, marcas[i + 1]!.ponto);
          const [a, b] = [vezes(soma(u, esquerda(u)), x * 0.9), vezes(sub(u, esquerda(u)), x * 0.9)];
          return [[sub(c, a), soma(c, a)], [sub(c, b), soma(c, b)]];
        }),
        TRACO_FINO_MM * 1.1,
        real ? '#5b5148' : TINTA,
      );
      for (const { ponto } of marcas) {
        const q = pincel.p(ponto);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 0.42 * POR_MM, 0, Math.PI * 2);
        pincel.preencher(real ? '#5b4a38' : TINTA);
      }
      return;
    }
    case 'defensa': {
      faixa(largura);
      pincel.preencher(real ? '#aab2b7' : '#fff');
      pincel.contornar(TRACO_FINO_MM * 1.6);
      tracar([paralela(caminho, largura * 0.14), paralela(caminho, -largura * 0.14)], TRACO_FINO_MM * 0.9);
      const l = largura * 0.62;
      ctx.beginPath();
      for (const { ponto, direcao: u } of aoLongo(caminho, Math.max(4, 7 * mm))) pincel.caminho(cantosGirados(ponto, l * 0.55, l, grausDe(u)), true);
      pincel.preencher(COR_DA_PAREDE);
      return;
    }
    case 'pneu':
      faixa(largura);
      ctx.globalAlpha = real ? 0.72 : 1;
      pincel.preencher(real ? '#1f2123' : '#9ba1a5');
      ctx.globalAlpha = 1;
      if (!real) tracar([paralela(caminho, largura / 2), paralela(caminho, -largura / 2)], TRACO_FINO_MM * 0.8, '#565c62');
      tracar([paralela(caminho, largura / 6), paralela(caminho, -largura / 6)], TRACO_FINO_MM * 0.8, real ? '#5a5e61' : '#e9ebea');
      return;
    case 'sulco':
      tracar([-0.5, -0.12, 0.2, 0.5].map((d) => paralela(caminho, largura * d)), TRACO_FINO_MM * 1.1, real ? '#3a3632' : TINTA);
      return;
    case 'traco':
      return;
  }
}

function desenharForma(pincel: Pincel, e: Forma): void {
  const { ctx, k } = pincel;
  const [l, h] = [e.largura * k, e.altura * k];
  const contorno = () => {
    ctx.beginPath();
    if (pincel.estilo === 'mao') {
      // A linha tremida é calculada na folha; aqui o papel já está girado, e ela volta para o centro da forma.
      const lista =
        e.forma === 'elipse'
          ? Array.from({ length: 48 }, (_, i) => soma(e, girar({ x: (Math.cos((i * Math.PI) / 24) * e.largura) / 2, y: (Math.sin((i * Math.PI) / 24) * e.altura) / 2 }, e.giro)))
          : cantosGirados(e, e.largura, e.altura, e.giro);
      const c = pincel.p(e);
      pincel.dobrar(lista, true).forEach((m, i) => {
        const q = girar(sub(pincel.p(m), c), -e.giro);
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
      ctx.closePath();
    } else if (e.forma === 'elipse') ctx.ellipse(0, 0, l / 2, h / 2, 0, 0, Math.PI * 2);
    else ctx.rect(-l / 2, -h / 2, l, h);
  };
  pincel.em(e, e.giro, () => {
    if (e.fundo === 'branco' || e.fundo === 'cinza') {
      contorno();
      pincel.preencher(e.fundo === 'branco' ? '#fff' : '#dcdedc');
    }
    if (e.fundo === 'hachura') {
      ctx.save();
      contorno();
      ctx.clip();
      const passo = 1.7 * POR_MM * Math.SQRT2;
      ctx.beginPath();
      for (let x = -(l + h) / 2; x < (l + h) / 2; x += passo) {
        ctx.moveTo(x - h / 2, h / 2);
        ctx.lineTo(x + h / 2, -h / 2);
      }
      pincel.contornar(TRACO_FINO_MM, COR_DA_LINHA[e.cor]);
      ctx.restore();
    }
    contorno();
    pincel.contornar(LINHA_MM[e.espessura], COR_DA_LINHA[e.cor], e.tracejada ? TRACEJADO : []);
  });
}

function desenharTexto(pincel: Pincel, e: Texto): void {
  const t = medidasDoTexto(e, pincel.amb);
  const entrelinha = t.tamanhoMm * ENTRELINHA * POR_MM;
  const topo = (-t.altura * pincel.k) / 2;
  pincel.em(e, e.giro, () => {
    t.linhas.forEach((linha, i) => {
      pincel.texto(linha, 0, topo + entrelinha * (i + 0.5) + t.tamanhoMm * 0.35 * POR_MM, {
        tamanhoMm: t.tamanhoMm,
        peso: e.negrito ? 700 : 500,
        cor: COR_DA_LINHA[e.cor],
        alinhar: 'center',
        halo: true,
      });
    });
  });
}

function desenharNorte(pincel: Pincel, e: Norte): void {
  const { ctx } = pincel;
  const u = POR_MM;
  pincel.em(e, 0, () => {
    ctx.beginPath();
    ctx.arc(0, 0, NORTE_MM.raio * u, 0, Math.PI * 2);
    pincel.preencher('#fff');
    pincel.contornar(TRACO_FINO_MM);
    ctx.save();
    ctx.rotate((e.giro * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -7.6 * u);
    ctx.lineTo(2.7 * u, 3.2 * u);
    ctx.lineTo(0, 1.6 * u);
    ctx.lineTo(-2.7 * u, 3.2 * u);
    ctx.closePath();
    pincel.preencher(TINTA);
    pincel.contornar(TRACO_FINO_MM);
    ctx.restore();
    // A letra acompanha a ponta da seta, mas fica sempre de pé.
    const r = (e.giro * Math.PI) / 180;
    const longe = 10.6 * u;
    pincel.texto('N', Math.sin(r) * longe, -Math.cos(r) * longe + 4.4 * 0.35 * u, { tamanhoMm: 4.4, peso: 700, alinhar: 'center' });
  });
}

// ---------------------------------------------------------------- medidas

const SEM_VALOR = '#9aa0a5';

function desenharCotaDaParede(pincel: Pincel, croqui: Croqui, w: Parede): void {
  if (!w.mostrarMedida || !croqui.camadas.paredes.visivel) return;
  desenharCota(pincel, croqui, desenhoDaCotaDaParede(w, pincel.amb.mm), w.medida, medidaNoDesenho(w));
}

function desenharCota(pincel: Pincel, croqui: Croqui, d: DesenhoDaCota, medida: Medida, noDesenho: number, pontas = [d.p, d.q]): void {
  const { ctx, amb } = pincel;
  const t = textoDaMedida(medida, noDesenho, temEscala(croqui), fontesInformadas(croqui), amb.mm);
  // Sem escala e sem número digitado não há o que mostrar. No editor fica um lembrete para digitar.
  if (!t && !pincel.edicao) return;
  const cor = t ? TINTA : SEM_VALOR;
  ctx.beginPath();
  pincel.caminho([d.p, d.q]);
  pincel.contornar(TRACO_FINO_MM * 1.2, cor, medida.tipo === 'calculada' ? [1.5, 1] : []);
  ctx.beginPath();
  for (const chamada of d.chamadas) pincel.caminho(chamada);
  pincel.contornar(TRACO_FINO_MM, cor);
  // Traço inclinado nas pontas, como em planta de arquitetura.
  ctx.beginPath();
  const u = direcao(d.p, d.q);
  const inclinado = vezes({ x: u.x - u.y, y: u.x + u.y }, 0.85 * POR_MM);
  for (const m of pontas) {
    const { x, y } = pincel.p(m);
    ctx.moveTo(x - inclinado.y, y + inclinado.x);
    ctx.lineTo(x + inclinado.y, y - inclinado.x);
  }
  pincel.contornar(TRACO_MM, cor);
  const texto = t?.texto ?? 'sem valor';
  const peso = t && !t.calculada ? 600 : 500;
  // Mais comprido que a linha, o texto encostaria nos traços das pontas.
  const curta = distancia(d.p, d.q) < (amb.medirTexto(texto, COTA_TEXTO_MM, peso) + 1.6) * amb.mm;
  pincel.em(d.texto, d.giro, () => {
    pincel.texto(texto, 0, curta ? -0.7 * POR_MM : 0, {
      tamanhoMm: COTA_TEXTO_MM,
      peso,
      italico: !t || t.calculada,
      cor,
      alinhar: 'center',
      halo: true,
    });
  });
}

function desenharMedidasDaVia(pincel: Pincel, croqui: Croqui, v: Via): void {
  if (!croqui.camadas.base.visivel) return;
  for (const { campo, d, texto, raio } of medidasMostradas(croqui, v, pincel.amb.mm)) {
    const medida = v.medidas[campo]!;
    if (!raio) {
      desenharCota(pincel, croqui, d, medida, 0);
      continue;
    }
    // O raio é uma seta do lado de dentro até o eixo da curva.
    pincel.ctx.beginPath();
    pincel.caminho([d.p, d.q]);
    pincel.contornar(TRACO_FINO_MM * 1.2);
    pontaDeSeta(pincel, d.q, d.p, 2.6);
    escreverNaLinha(pincel, texto, d.texto, d.giro, COTA_TEXTO_MM);
  }
}

function escreverNaLinha(pincel: Pincel, texto: string, onde: Ponto, giro: number, tamanhoMm: number, cor = TINTA): void {
  pincel.em(onde, giro, () => pincel.texto(texto, 0, 0, { tamanhoMm, peso: 600, cor, alinhar: 'center', halo: true }));
}

/** Linhas dos pontos fixos até o vestígio, com as distâncias digitadas. */
function desenharAmarracao(pincel: Pincel, croqui: Croqui, v: Vestigio): void {
  if (!mostraAmarracao(croqui, v)) return;
  const { ctx } = pincel;
  const linhas = ligacoes(croqui.elementos, v);
  ctx.beginPath();
  for (const l of linhas) pincel.caminho([l.de, l.ate]);
  pincel.contornar(TRACO_FINO_MM * 1.2, COR_DA_AMARRACAO);
  if (v.amarracao?.tipo === 'coordenadas') desenharEsquadro(pincel, linhas);
  if (v.amarracao && v.amarracao.ponto !== 'c') {
    const p = pincel.p(pontoMedido(v));
    ctx.beginPath();
    ctx.arc(p.x, p.y, 0.7 * POR_MM, 0, Math.PI * 2);
    pincel.preencher(TINTA);
  }
}

function escreverAmarracao(pincel: Pincel, croqui: Croqui, v: Vestigio): void {
  if (!mostraAmarracao(croqui, v)) return;
  const { amb } = pincel;
  const { mm } = amb;
  const fontes = fontesInformadas(croqui);
  for (const l of ligacoes(croqui.elementos, v)) {
    const t = textoDaMedida(l.medida, 0, false, fontes, mm)!;
    // Linha curta demais para o texto: ele continua na tabela.
    if (distancia(l.de, l.ate) < amb.medirTexto(t.texto, AMARRACAO_TEXTO_MM, 600) * 0.55 * mm) continue;
    const giro = grausLegiveis(grausDe(direcao(l.de, l.ate)));
    const cima = { x: Math.sin((giro * Math.PI) / 180), y: -Math.cos((giro * Math.PI) / 180) };
    escreverNaLinha(pincel, t.texto, soma(meio(l.de, l.ate), vezes(cima, 0.9 * mm)), giro, AMARRACAO_TEXTO_MM, COR_DA_AMARRACAO);
  }
}

/** Sinal de ângulo reto onde o x termina e o y começa. */
function desenharEsquadro(pincel: Pincel, [x, y]: ReturnType<typeof ligacoes>): void {
  const lado = 1.8 * pincel.amb.mm;
  if (!x || !y || distancia(x.de, x.ate) < 2 * lado || distancia(y.de, y.ate) < 2 * lado) return;
  const [u, w] = [vezes(direcao(x.ate, x.de), lado), vezes(direcao(y.de, y.ate), lado)];
  pincel.ctx.beginPath();
  pincel.caminho([soma(x.ate, u), soma(soma(x.ate, u), w), soma(x.ate, w)]);
  pincel.contornar(TRACO_FINO_MM, COR_DA_AMARRACAO);
}

/** Quadrado com a letra do ponto fixo, igual no desenho e na legenda. */
export function desenharLetra(pincel: Pincel, letra: string, x: number, y: number): void {
  const { ctx } = pincel;
  const l = LETRA_MM * POR_MM;
  ctx.beginPath();
  ctx.rect(x - l, y - l, 2 * l, 2 * l);
  pincel.preencher(TINTA);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 0.35 * POR_MM;
  ctx.stroke();
  const tamanhoMm = [4, 3.2, 2.5][letra.length - 1] ?? 2.5;
  pincel.texto(letra, x, y + tamanhoMm * 0.35 * POR_MM, { tamanhoMm, peso: 700, cor: '#ffffff', alinhar: 'center' });
}

function desenharReferencia(pincel: Pincel, r: Referencia): void {
  const { ctx, amb } = pincel;
  const c = centroDoMarcador(r, amb.mm);
  ctx.beginPath();
  pincel.caminho([r, c]);
  pincel.contornar(TRACO_FINO_MM * 1.2);
  const { x, y } = pincel.p(r);
  ctx.beginPath();
  ctx.arc(x, y, 0.9 * POR_MM, 0, Math.PI * 2);
  pincel.preencher(TINTA);
  const l = pincel.p(c);
  desenharLetra(pincel, r.letra, l.x, l.y);
}

/** Contorno do elemento, para destacar a seleção. */
export function contornoDoElemento(croqui: Croqui, e: Elemento, pincel: Pick<Pincel, 'amb'>): Ponto[] {
  if (e.tipo === 'parede') return corpoDaParede(e);
  if (e.tipo === 'via') return desenhoDaVia(e).contorno;
  if (e.tipo === 'referencia') {
    const c = caixaDaLetra(e, pincel.amb.mm);
    return cantosGirados({ x: c.x + c.largura / 2, y: c.y + c.altura / 2 }, c.largura, c.altura, 0);
  }
  if (e.tipo === 'simbolo' || (e.tipo === 'vestigio' && e.simbolo !== null)) return cantosDoObjeto(e, pincel.amb);
  if (e.tipo === 'forma' || e.tipo === 'imagem') return cantosGirados(e, e.largura, e.altura, e.giro);
  if (e.tipo === 'texto') {
    const t = medidasDoTexto(e, pincel.amb);
    return cantosGirados(e, t.largura, t.altura, e.giro);
  }
  if (e.tipo === 'norte') return cantosDoNorte(e, pincel.amb.mm);
  if (e.tipo === 'abertura') {
    const w = croqui.elementos.find((x): x is Parede => x.id === e.parede && x.tipo === 'parede');
    if (!w) return [];
    const a = pontoNaParede(w, e.posicao - e.largura / 2);
    const b = pontoNaParede(w, e.posicao + e.largura / 2);
    const fora = vezes(paraFora(w), w.espessura);
    return [a, b, soma(b, fora), soma(a, fora)];
  }
  const c = caixaDoElemento(croqui, e, pincel.amb);
  if (!c) return [];
  return [
    { x: c.x, y: c.y },
    { x: c.x + c.largura, y: c.y },
    { x: c.x + c.largura, y: c.y + c.altura },
    { x: c.x, y: c.y + c.altura },
  ];
}
