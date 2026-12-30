// Tela do editor.
import { useEffect } from 'react';
import { avisar } from '../comum/avisos.ts';
import { CampoMedida } from '../comum/campos.tsx';
import { Icone } from '../comum/Icone.tsx';
import { ir, voltar } from '../comum/rota.ts';
import { useTelaLarga } from '../comum/tela.ts';
import { achar, definirMedidaDaParede, trocar } from '../dominio/croqui.ts';
import type { Croqui, Parede } from '../dominio/tipos.ts';
import { abrirPainel, colocarTexto, duplicar, empurrar, excluir, mudarGrade, pronto, usarFerramenta } from './acoes.ts';
import { Ajuda } from './Ajuda.tsx';
import { Barra } from './Barra.tsx';
import { croquiAtual, desfazer, gravar, ler, mudar, refazer, useEditor, verTudo } from './estado.ts';
import { Gaveta, Lado } from './Painel.tsx';
import { Palco } from './Palco.tsx';
import { salvarAgora, useSalvamento } from './salvamento.ts';

/** "Croqui 01: Planta baixa" vira "Croqui 01" onde não cabe tudo. */
export const tituloCurto = (titulo: string): string => titulo.split(':')[0]!.trim() || 'Croqui';

const SALVAMENTO = { salvo: 'Salvo neste aparelho', salvando: 'Salvando…', erro: 'Não foi salvo' };

function Topo({ croqui, larga }: { croqui: Croqui; larga: boolean }) {
  const pode = useEditor((s) => s.passado.length > 0);
  const podeRefazer = useEditor((s) => s.futuro.length > 0);
  const situacao = useSalvamento((s) => s.situacao);
  return (
    <header className="topo">
      <button className="so-icone" aria-label="Voltar para Meus croquis" onClick={() => voltar('/')}>
        <Icone nome="voltar" />
      </button>
      <button className="titulo" aria-label={`Mudar o título: ${croqui.titulo}`} onClick={() => abrirPainel('titulo')}>
        {larga ? croqui.titulo || 'Croqui sem título' : tituloCurto(croqui.titulo)}
      </button>
      {(larga || situacao === 'erro') && (
        <small className={situacao === 'erro' ? 'com-erro' : undefined} role="status">
          {SALVAMENTO[situacao]}
        </small>
      )}
      <button className="so-icone" aria-label="Desfazer" disabled={!pode} onClick={desfazer}>
        <Icone nome="desfazer" />
      </button>
      <button className="so-icone" aria-label="Refazer" disabled={!podeRefazer} onClick={refazer}>
        <Icone nome="refazer" />
      </button>
      <button className="principal curto" onClick={() => ir(`/croqui/${croqui.id}/exportar`)}>
        <Icone nome="exportar" tamanho={20} /> Exportar
      </button>
    </header>
  );
}

/** Enquanto se desenham paredes, a medida da última pode ser digitada sem largar a ferramenta. */
function UltimaParede() {
  const e = useEditor((s) => {
    const x = s.croqui && s.ultimaParede ? achar(s.croqui, s.ultimaParede) : undefined;
    return x?.tipo === 'parede' ? x : null;
  });
  const ferramenta = useEditor((s) => s.ferramenta);
  if (!e || ferramenta !== 'parede') return null;
  const definir = (valor: number, casas: number) => {
    const com = trocar<Parede>(croquiAtual(), e.id, (w) => ({ ...w, mostrarMedida: true }));
    const novo = definirMedidaDaParede(com, e.id, { tipo: 'aferida', valor, casas });
    const { inicio } = ler();
    // A próxima parede sai da ponta que acabou de mudar de lugar.
    const w = achar(novo, e.id) as Parede;
    gravar(novo, inicio?.ancora?.id === e.id ? { inicio: { ...inicio, ponto: w.b } } : {});
  };
  return (
    <div className="ultima-parede" key={e.id}>
      <CampoMedida
        rotulo="Medida interna desta parede"
        valor={e.medida.tipo === 'calculada' ? null : e.medida}
        exemplo="ex.: 4,20"
        aoDefinir={(m) => definir(m.valor, m.casas)}
        aoLimpar={() => gravar(definirMedidaDaParede(croquiAtual(), e.id, { tipo: 'calculada' }))}
      />
      <button className="principal curto" onClick={pronto}>
        <Icone nome="pronto" tamanho={20} /> Terminar
      </button>
    </div>
  );
}

const DE_UMA_LETRA: Record<string, () => void> = {
  v: pronto,
  m: () => usarFerramenta('medida'),
  t: () => colocarTexto(),
  p: () => usarFerramenta('parede'),
  l: () => usarFerramenta('linha'),
  s: () => abrirPainel('simbolos'),
  g: () => mudarGrade({ mostrar: !croquiAtual().grade.mostrar }),
  '0': () => verTudo(),
};

function atalhos(e: KeyboardEvent): void {
  if ((e.target as Element).closest('input, textarea, select')) return;
  const comando = e.ctrlKey || e.metaKey;
  const tecla = e.key.toLowerCase();
  const { selecao, painel, ferramenta } = ler();
  let feito = true;
  if (comando && tecla === 'z') (e.shiftKey ? refazer : desfazer)();
  else if (comando && tecla === 'y') refazer();
  else if (comando && tecla === 'd' && selecao.length > 0) duplicar();
  else if (comando && tecla === 's') void salvarAgora().then(() => useSalvamento.getState().situacao === 'salvo' && avisar({ texto: 'Salvo neste aparelho.' }));
  else if (!comando && !e.altKey && DE_UMA_LETRA[tecla]) DE_UMA_LETRA[tecla]();
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selecao.length > 0) excluir();
  else if (e.key === 'Escape') {
    if (ler().inicio) mudar({ inicio: null });
    else if (selecao.length > 0 || painel || ferramenta !== 'selecionar') pronto();
  } else if (e.key.startsWith('Arrow') && selecao.length > 0) {
    // Um centímetro num cômodo, dez numa rua; com Shift, dez vezes mais.
    const passo = 10 ** Math.floor(Math.log10(croquiAtual().folha.largura / 160)) * (e.shiftKey ? 10 : 1);
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    empurrar({ x: dx! * passo, y: dy! * passo });
  } else feito = false;
  if (feito) e.preventDefault();
}

export function Editor() {
  const croqui = useEditor((s) => s.croqui);
  const painel = useEditor((s) => s.painel);
  const larga = useTelaLarga();

  useEffect(() => {
    addEventListener('keydown', atalhos);
    return () => {
      removeEventListener('keydown', atalhos);
      pronto();
    };
  }, []);

  if (!croqui) return null;
  return (
    <div className="editor">
      <Topo croqui={croqui} larga={larga} />
      <div className="miolo">
        {larga && <Barra larga />}
        <main className="centro">
          <Palco />
          {(larga || !painel) && <Ajuda />}
          <UltimaParede />
          {!larga && (painel ? <Gaveta painel={painel} /> : <Barra larga={false} />)}
        </main>
        {larga && <Lado />}
      </div>
    </div>
  );
}
