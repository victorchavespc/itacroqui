import { Component, lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { fotosUsadas, lerCroqui } from './armazenamento/croquis.ts';
import { abrirFotos } from './armazenamento/fotos.ts';
import { AvisoNaTela } from './comum/AvisoNaTela.tsx';
import { avisar } from './comum/avisos.ts';
import { ir, type Rota, useRota } from './comum/rota.ts';
import { Editor } from './editor/Editor.tsx';
import { abrirNoEditor, ler } from './editor/estado.ts';
import { ligarSalvamento } from './editor/salvamento.ts';
import { Ajuda } from './telas/Ajuda.tsx';
import { Exportar } from './telas/Exportar.tsx';
import { Inicio } from './telas/Inicio.tsx';
import { EscolherBase, Novo } from './telas/Novo.tsx';

/** A vista 3D é pesada: só é baixada por quem abre. */
const Vista3D = lazy(() => import('./telas/Vista3D.tsx'));

/** Abre o croqui do endereço e o mantém salvo enquanto se edita ou exporta. */
function CroquiAberto({ id, tela }: { id: string; tela: 'editor' | 'exportar' | 'vista3d' }) {
  const [situacao, setSituacao] = useState<'abrindo' | 'pronto' | 'falta'>(() => (ler().croqui?.id === id ? 'pronto' : 'abrindo'));
  useEffect(() => {
    if (situacao !== 'abrindo') return;
    let atual = true;
    (async () => {
      const croqui = await lerCroqui(id);
      if (croqui) await abrirFotos(fotosUsadas(croqui));
      if (!atual) return;
      if (croqui) abrirNoEditor(croqui);
      setSituacao(croqui ? 'pronto' : 'falta');
    })().catch((erro: unknown) => {
      console.error(erro);
      if (atual) setSituacao('falta');
    });
    return () => {
      atual = false;
    };
  }, [id, situacao]);
  useEffect(() => (situacao === 'pronto' ? ligarSalvamento() : undefined), [situacao]);

  if (situacao === 'abrindo') return null;
  if (situacao === 'falta') {
    return (
      <div className="tela">
        <div className="coluna">
          <h1>Croqui não encontrado</h1>
          <p>Ele não está guardado neste aparelho. Se você tem o arquivo .croqui, abra por ele na tela inicial.</p>
          <button className="principal" onClick={() => ir('/', true)}>
            Ir para Meus croquis
          </button>
        </div>
      </div>
    );
  }
  if (tela === 'editor') return <Editor />;
  if (tela === 'exportar') return <Exportar />;
  return (
    <Suspense fallback={<p className="abrindo">Abrindo a vista 3D…</p>}>
      <Vista3D />
    </Suspense>
  );
}

function Tela({ rota }: { rota: Rota }) {
  switch (rota.tela) {
    case 'inicio':
      return <Inicio />;
    case 'ajuda':
      return <Ajuda />;
    case 'novo':
      return rota.passo === 'tipo' ? <Novo /> : <EscolherBase tipo={rota.passo} />;
    case 'editor':
    case 'exportar':
    case 'vista3d':
      return <CroquiAberto key={rota.id} id={rota.id} tela={rota.tela} />;
  }
}

/** Um erro de programação não pode deixar a pessoa diante de uma tela branca. */
class Protecao extends Component<{ children: ReactNode }, { falhou: boolean }> {
  override state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  override render() {
    if (!this.state.falhou) return this.props.children;
    return (
      <div className="tela">
        <div className="coluna">
          <h1>Algo deu errado</h1>
          <p>O croqui está guardado neste aparelho até a última mudança. Abra o site de novo para continuar.</p>
          <button
            className="principal"
            onClick={() => {
              location.hash = '#/';
              location.reload();
            }}
          >
            Abrir de novo
          </button>
        </div>
      </div>
    );
  }
}

export function App() {
  const rota = useRota();
  // O recado de uma tela não acompanha a pessoa até a outra.
  const endereco = JSON.stringify(rota);
  useLayoutEffect(() => avisar(null), [endereco]);
  return (
    <Protecao>
      <Tela rota={rota} />
      {/* No editor o aviso fica junto do desenho. */}
      {rota.tela !== 'editor' && <AvisoNaTela />}
    </Protecao>
  );
}
