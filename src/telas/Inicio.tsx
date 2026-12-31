// Lista dos croquis guardados neste aparelho.
import { type DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { Resumo } from '../armazenamento/banco.ts';
import { apagarCroqui, duplicarCroqui, listarCroquis, semBackup } from '../armazenamento/croquis.ts';
import { avisar } from '../comum/avisos.ts';
import { SEM_CORRETOR } from '../comum/campos.tsx';
import { Dialogo } from '../comum/Dialogo.tsx';
import { Icone } from '../comum/Icone.tsx';
import { dispensar, instalarAgora, useInstalar } from '../comum/instalar.ts';
import { ir } from '../comum/rota.ts';
import { ehIphone, instalado } from '../comum/tela.ts';
import { combina } from '../dominio/dados.ts';
import type { TipoDeCroqui } from '../dominio/tipos.ts';
import { salvarAgora } from '../editor/salvamento.ts';
import { abrirArquivo, salvarBackup } from './arquivos.ts';

export const NOME_DO_TIPO: Record<TipoDeCroqui, string> = {
  interno: 'Local interno',
  via: 'Via pública e trânsito',
  veiculo: 'Veículo',
  corpo: 'Corpo humano',
  trajetoria: 'Trajetória de disparo',
  externo: 'Área externa e rural',
  branco: 'Em branco',
};

export function quando(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const hora = `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (dias === 0) return `hoje às ${hora}`;
  if (dias === 1) return `ontem às ${hora}`;
  return d.toLocaleDateString('pt-BR');
}

/** Com poucos croquis a lista inteira cabe na tela e a busca só atrapalha. */
const MUITOS = 4;

function Instalar({ jaTem }: { jaTem: boolean }) {
  const { convite, dispensado } = useInstalar();
  if (instalado() || dispensado || (!convite && !ehIphone())) return null;
  return (
    <div className="caixa">
      <Icone nome="aparelho" />
      <div>
        <p>
          <b>Ponha o itacroqui na Tela de Início.</b>{' '}
          {convite
            ? 'Ele abre como um aplicativo e o aparelho cuida melhor dos seus croquis.'
            : `No Safari, toque em Compartilhar e em Adicionar à Tela de Início. ${
                jaTem
                  ? 'O ícone não enxerga os croquis feitos no Safari: leve-os pelo arquivo .croqui.'
                  : 'Faça isso antes de começar: o ícone guarda os croquis separados do Safari.'
              }`}
        </p>
        <div className="botoes">
          {convite && (
            <button className="secundario" onClick={() => void instalarAgora()}>
              Instalar
            </button>
          )}
          <button className="discreto" onClick={dispensar}>
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}

function MenuDoCroqui({ r, aoFechar, aoMudar }: { r: Resumo; aoFechar: () => void; aoMudar: () => void }) {
  const [apagando, setApagando] = useState(false);
  const fazer = (acao: () => Promise<unknown>) => async () => {
    try {
      await acao();
    } catch (erro) {
      console.error(erro);
      avisar({ texto: 'Não deu certo. Tente de novo.', erro: true });
    }
    aoFechar();
    aoMudar();
  };
  if (apagando) {
    return (
      <Dialogo titulo="Excluir este croqui?" aoFechar={aoFechar}>
        <p>
          “{r.titulo}” sai deste aparelho e não dá para recuperar.
          {semBackup(r) && ' Ele ainda não tem arquivo .croqui salvo.'}
        </p>
        <button className="perigo" onClick={fazer(() => apagarCroqui(r.id))}>
          <Icone nome="excluir" /> Excluir
        </button>
        <button className="secundario" onClick={aoFechar}>
          Manter
        </button>
      </Dialogo>
    );
  }
  return (
    <Dialogo titulo={r.titulo || 'Croqui sem título'} aoFechar={aoFechar}>
      <div className="menu">
        <button onClick={() => ir(`/croqui/${r.id}`)}>
          <Icone nome="desenho" /> Abrir
        </button>
        <button onClick={() => ir(`/croqui/${r.id}/exportar`)}>
          <Icone nome="exportar" /> Exportar
        </button>
        <button onClick={() => ir(`/croqui/${r.id}/3d`)}>
          <Icone nome="cubo" /> Ver em 3D
        </button>
        <button onClick={fazer(() => duplicarCroqui(r.id))}>
          <Icone nome="duplicar" /> Duplicar
        </button>
        <button onClick={fazer(() => salvarBackup([r.id]))}>
          <Icone nome="salvar" /> Salvar arquivo .croqui
        </button>
        <button className="vermelho" onClick={() => setApagando(true)}>
          <Icone nome="excluir" /> Excluir
        </button>
      </div>
    </Dialogo>
  );
}

export function Inicio() {
  const [croquis, setCroquis] = useState<Resumo[] | null>(null);
  const [menu, setMenu] = useState<Resumo | null>(null);
  const [busca, setBusca] = useState('');
  const [soltando, setSoltando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const atualizar = useCallback(() => {
    // Quem acabou de sair do editor pode ainda ter uma mudança sendo guardada.
    salvarAgora().then(listarCroquis).then(setCroquis, (erro: unknown) => {
      console.error(erro);
      setCroquis([]);
      avisar({ texto: 'Este navegador não deixa guardar croquis. Saia da navegação anônima ou use outro navegador.', erro: true });
    });
  }, []);
  useEffect(atualizar, [atualizar]);

  const abrir = async (f: File | undefined) => {
    if (!f) return;
    const novos = await abrirArquivo(f);
    if (novos.length === 1) ir(`/croqui/${novos[0]}`);
    else if (novos.length > 1) atualizar();
  };

  const pendentes = croquis?.filter(semBackup) ?? [];
  const achados = croquis?.filter((r) => combina(r.busca ?? r.titulo, busca)) ?? [];
  const guardar = (quais: readonly Resumo[]) =>
    void salvarBackup(quais.map((r) => r.id)).then(atualizar, () => avisar({ texto: 'Não consegui salvar o arquivo.', erro: true }));
  const temArquivo = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <div
      className={soltando ? 'tela inicio soltando' : 'tela inicio'}
      onDragOver={(e) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setSoltando(true);
      }}
      onDragLeave={(e) => e.relatedTarget === null && setSoltando(false)}
      onDrop={(e) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setSoltando(false);
        void abrir(e.dataTransfer.files[0]);
      }}
    >
      <div className="coluna">
        <header className="marca">
          <h1>itacroqui</h1>
          <p>Croquis salvos só neste aparelho</p>
        </header>
        <button className="principal" onClick={() => ir('/novo')}>
          <Icone nome="novo" /> Novo croqui
        </button>
        <button className="secundario" onClick={() => arquivo.current!.click()}>
          <Icone nome="pasta" /> Abrir arquivo .croqui
        </button>
        <input
          ref={arquivo}
          type="file"
          hidden
          aria-label="Arquivo .croqui"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            void abrir(f);
          }}
        />
        {pendentes.length > 0 && (
          <div className="caixa amarela">
            <Icone nome="salvar" />
            <div>
              <p>
                <b>{pendentes.length === 1 ? '1 croqui sem backup.' : `${pendentes.length} croquis sem backup.`}</b> Guarde o arquivo .croqui no Drive ou em
                Arquivos.
              </p>
              <button
                className="secundario"
                onClick={() => guardar(pendentes)}
              >
                Salvar backup
              </button>
            </div>
          </div>
        )}
        {croquis && croquis.length > 0 && (
          <section>
            <h2>Meus croquis</h2>
            {croquis.length > MUITOS && (
              <label className="busca">
                <Icone nome="busca" tamanho={20} />
                <input type="search" value={busca} placeholder="Buscar croqui" aria-label="Buscar croqui" {...SEM_CORRETOR} autoCapitalize="none" onChange={(e) => setBusca(e.target.value)} />
              </label>
            )}
            {achados.length === 0 && <p className="nota">Nenhum croqui com “{busca.trim()}”.</p>}
            <ul className="croquis">
              {achados.map((r) => (
                <li key={r.id}>
                  <button className="abrir" onClick={() => ir(`/croqui/${r.id}`)}>
                    <span className="miniatura">{r.miniatura && <img src={r.miniatura} alt="" />}</span>
                    <span>
                      <b>{r.titulo || 'Croqui sem título'}</b>
                      {NOME_DO_TIPO[r.tipo]}, {quando(r.alteradoEm)}
                    </span>
                  </button>
                  <button className="so-icone" aria-label={`Opções de ${r.titulo}`} onClick={() => setMenu(r)}>
                    <Icone nome="menu" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {croquis && croquis.length > 1 && (
          <button className="secundario" onClick={() => guardar(croquis)}>
            <Icone nome="salvar" /> Backup de todos ({croquis.length})
          </button>
        )}
        {croquis && <Instalar jaTem={croquis.length > 0} />}
        {croquis?.length === 0 && <p className="nota">Escolha um cômodo pronto, digite as medidas e coloque os vestígios. O croqui sai pronto para o Word.</p>}
        <footer>
          <button className="discreto" onClick={() => ir('/ajuda')}>
            <Icone nome="ajuda" tamanho={20} /> Ajuda e aparência
          </button>
          Versão {__VERSAO__}
        </footer>
      </div>
      {menu && <MenuDoCroqui r={menu} aoFechar={() => setMenu(null)} aoMudar={atualizar} />}
    </div>
  );
}
