// A área do desenho: recebe dedo, mouse e caneta e mostra a folha com o que está sendo feito por cima.
import type Konva from 'konva';
import { type DragEvent, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { Layer, Shape, Stage } from 'react-konva';
import { AvisoNaTela } from '../comum/AvisoNaTela.tsx';
import { Icone } from '../comum/Icone.tsx';
import { desenharFolha, medirFolha } from '../desenho/folha.ts';
import { aoAbrirImagem } from '../desenho/imagens.ts';
import { LARGURA, POR_MM } from '../desenho/pincel.ts';
import { caixaDosPontos } from '../dominio/geometria.ts';
import { doTipo, type Referencia } from '../dominio/tipos.ts';
import { colocarSimbolo, colocarVestigio, lugaresParaEscolher } from './acoes.ts';
import { croquiVisivel, irPara, ler, mudar, mudarTela, useEditor, verTudo } from './estado.ts';
import { Gestos, type Ponteiro } from './gestos.ts';
import { ARRASTADO, SO_NUMERO } from './paineis/Simbolos.tsx';
import { caixaDosElementos, desenharSobreposicao } from './sobreposicao.ts';
import { paraLocal, paraTela, pxPorMetro, telaLarga } from './vista.ts';

// O contexto do navegador por trás do contexto do Konva. O desenho é o mesmo da exportação.
const nativo = (c: Konva.Context): CanvasRenderingContext2D => c._context;

function Folha() {
  const croqui = useEditor(croquiVisivel);
  const vista = useEditor((s) => s.vista);
  const [abertas, redesenhar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => aoAbrirImagem(redesenhar), []);
  const desenhar = useMemo(
    () => (contexto: Konva.Context) => {
      if (!croqui) return;
      const ctx = nativo(contexto);
      ctx.save();
      ctx.translate(vista.x, vista.y);
      ctx.scale(vista.escala, vista.escala);
      ctx.save();
      ctx.shadowColor = 'rgba(21,24,27,.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
      // Só pela sombra: o branco da folha é pintado junto com o desenho.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, LARGURA, medirFolha(croqui).alturaTotal * POR_MM);
      ctx.restore();
      desenharFolha(ctx, croqui, { edicao: true });
      ctx.restore();
    },
    // `abertas` muda quando uma foto termina de abrir.
    [croqui, vista, abertas],
  );
  return <Shape listening={false} sceneFunc={desenhar} />;
}

function Sobreposicao() {
  const estado = useEditor();
  return <Shape listening={false} sceneFunc={(contexto: Konva.Context) => desenharSobreposicao(nativo(contexto), estado)} />;
}

/** Os lugares possíveis do vestígio e os pontos fixos precisam caber juntos na tela, para o Perito comparar. */
function mostrarLugares(): boolean {
  const e = ler();
  const opcoes = lugaresParaEscolher(e);
  if (!opcoes || !e.croqui || !e.tela.largura) return false;
  if (opcoes.escolhido !== null) return true;
  const croqui = e.croqui;
  const refs = croqui.elementos.filter((x) => x.tipo === 'referencia' && opcoes.vestigio.amarracao!.refs.includes(x.id)) as Referencia[];
  const c = caixaDosPontos([...opcoes.lugares, ...refs].map((p) => paraTela(croqui, e.vista, p)));
  const margem = 26;
  if (c.x >= margem && c.y >= margem && c.x + c.largura <= e.tela.largura - margem && c.y + c.altura <= e.tela.altura - margem) return true;
  const f = Math.min(1, (e.tela.largura - 2 * margem) / Math.max(1, c.largura), (e.tela.altura - 2 * margem) / Math.max(1, c.altura));
  const eixo = (meio: number, vista: number, total: number) => total / 2 - (meio - vista) * f;
  // No celular, fechar a gaveta traz a folha inteira de volta.
  if (telaLarga()) mudar({ ajustada: false });
  irPara({ escala: e.vista.escala * f, x: eixo(c.x + c.largura / 2, e.vista.x, e.tela.largura), y: eixo(c.y + c.altura / 2, e.vista.y, e.tela.altura) });
  return true;
}

/** Desloca a folha para o que está sendo editado não ficar cortado nem atrás da gaveta ou do teclado. */
function trazerParaVista(): void {
  const e = ler();
  const ids = e.selecao.length > 0 ? e.selecao : e.ultimaParede ? [e.ultimaParede] : [];
  const c = e.tela.largura ? caixaDosElementos(e, ids) : null;
  if (!c) return;
  const margem = 6;
  const falta = (inicio: number, tamanho: number, total: number) => {
    const espaco = total - 2 * margem;
    if (tamanho > espaco) {
      // Não cabe inteiro: basta um bom pedaço à vista.
      const aVista = Math.min(inicio + tamanho, total) - Math.max(inicio, 0);
      return aVista >= espaco / 2 ? 0 : margem - inicio;
    }
    return Math.max(0, margem - inicio) - Math.max(0, inicio + tamanho - (total - margem));
  };
  const dx = falta(c.x, c.largura, e.tela.largura);
  const dy = falta(c.y, c.altura, e.tela.altura);
  if (dx || dy) irPara({ ...e.vista, x: e.vista.x + dx, y: e.vista.y + dy });
}

export function Palco() {
  const caixa = useRef<HTMLDivElement>(null);
  const gestos = useMemo(() => new Gestos(), []);
  const tela = useEditor((s) => s.tela);
  const ajustada = useEditor((s) => s.ajustada);
  const painel = useEditor((s) => s.painel);
  const selecao = useEditor((s) => s.selecao);
  const ultimaParede = useEditor((s) => s.ultimaParede);
  const amarrando = useEditor((s) => s.amarrando);
  const resumo = useEditor((s) => {
    const { elementos } = s.croqui ?? { elementos: [] };
    return `Desenho com ${elementos.length} objetos, dos quais ${doTipo(elementos, 'vestigio').length} vestígios`;
  });
  // Onde fica o ponto zero do desenho e quantos pixels tem um metro: é por aqui que os testes acertam o toque.
  const origem = useEditor((s) => {
    if (!s.croqui) return '';
    const zero = paraTela(s.croqui, s.vista, { x: 0, y: 0 });
    return [zero.x, zero.y, pxPorMetro(s.croqui, s.vista)].map((n) => n.toFixed(4)).join(' ');
  });

  useLayoutEffect(() => {
    const el = caixa.current!;
    const medir = () => mudarTela({ largura: el.clientWidth, altura: el.clientHeight });
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!gestos.livre || (painel === 'amarrar' && mostrarLugares())) return;
    if (painel === 'editar' || ultimaParede || selecao.length === 1) trazerParaVista();
  }, [gestos, painel, selecao, ultimaParede, tela, amarrando]);

  useEffect(() => {
    const el = caixa.current!;
    const ponto = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const ponteiro = (e: PointerEvent): Ponteiro => ({
      id: e.pointerId,
      p: ponto(e),
      dedo: e.pointerType === 'touch',
      botao: e.button,
      somar: e.shiftKey || e.ctrlKey || e.metaKey,
      solto: e.altKey,
    });
    const desce = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      gestos.desce(ponteiro(e));
    };
    const move = (e: PointerEvent) => {
      // O navegador junta vários movimentos num só; no traço à mão livre todos importam.
      const todos = e.pointerType !== 'mouse' && ler().ferramenta === 'livre' ? (e.getCoalescedEvents?.() ?? []) : [];
      for (const parte of todos.length > 1 ? todos : [e]) gestos.move(ponteiro(parte));
      if (e.pointerType === 'mouse') el.style.cursor = gestos.cursor(ponto(e));
    };
    const sobe = (e: PointerEvent) => gestos.sobe(ponteiro(e));
    const cancela = () => gestos.cancela();
    const sai = () => gestos.sai();
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      // Mouse comum: a roda aproxima. Touchpad: dois dedos deslocam e o gesto de pinça aproxima.
      const linhas = e.deltaMode === 1 ? 30 : 1;
      const mouse = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 80);
      const pinca = e.ctrlKey || e.metaKey;
      gestos.roda(ponto(e), e.deltaX * linhas, e.deltaY * linhas * (pinca && !mouse ? 4.5 : 1), pinca || mouse);
    };
    const semMenu = (e: Event) => e.preventDefault();
    const espaco = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as Element).closest('input, textarea, button, select')) {
        gestos.espaco = e.type === 'keydown';
        el.style.cursor = gestos.espaco ? 'grab' : '';
        e.preventDefault();
      }
      if (e.key === 'Escape' && e.type === 'keydown') gestos.cancela();
    };
    el.addEventListener('pointerdown', desce);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', sobe);
    el.addEventListener('pointercancel', cancela);
    el.addEventListener('pointerleave', sai);
    el.addEventListener('wheel', roda, { passive: false });
    el.addEventListener('contextmenu', semMenu);
    // O Safari amplia a página inteira com dois dedos se isto não for impedido.
    el.addEventListener('gesturestart', semMenu);
    addEventListener('keydown', espaco);
    addEventListener('keyup', espaco);
    return () => {
      el.removeEventListener('pointerdown', desce);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', sobe);
      el.removeEventListener('pointercancel', cancela);
      el.removeEventListener('pointerleave', sai);
      el.removeEventListener('wheel', roda);
      el.removeEventListener('contextmenu', semMenu);
      el.removeEventListener('gesturestart', semMenu);
      removeEventListener('keydown', espaco);
      removeEventListener('keyup', espaco);
      gestos.cancela();
    };
  }, [gestos]);

  const soltar = (e: DragEvent) => {
    const id = e.dataTransfer.getData(ARRASTADO);
    const { croqui, vista: v } = ler();
    if (!id || !croqui) return;
    e.preventDefault();
    const r = caixa.current!.getBoundingClientRect();
    const onde = paraLocal(croqui, v, { x: e.clientX - r.left, y: e.clientY - r.top });
    if (id === SO_NUMERO) colocarVestigio(null, onde);
    else colocarSimbolo(id, onde);
  };

  return (
    <div className="palco">
      <div
        className="mesa"
        ref={caixa}
        role="img"
        aria-label={resumo}
        data-origem={origem}
        onDragOver={(e) => e.dataTransfer.types.includes(ARRASTADO) && e.preventDefault()}
        onDrop={soltar}
      >
        <Stage width={tela.largura} height={tela.altura} listening={false}>
          <Layer listening={false}>
            <Folha />
          </Layer>
          <Layer listening={false}>
            <Sobreposicao />
          </Layer>
        </Stage>
      </div>
      <div className="por-cima">
        {!ajustada && (
          <button className="flutua" onClick={() => verTudo()}>
            <Icone nome="tudo" tamanho={20} /> Ver tudo
          </button>
        )}
        <AvisoNaTela />
      </div>
    </div>
  );
}
