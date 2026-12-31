// Novo croqui: escolher o tipo e, conforme ele, a base e as medidas.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { guardarFoto, listarCroquis, proximoTitulo, salvarCroqui } from '../armazenamento/croquis.ts';
import { abrirFotos, prepararFoto } from '../armazenamento/fotos.ts';
import { avisar } from '../comum/avisos.ts';
import { croquiDoComodo, FormComodo } from '../comum/FormComodo.tsx';
import { croquiDoVeiculo, FormVeiculo } from '../comum/FormVeiculo.tsx';
import { croquiDaVia, FormVia } from '../comum/FormVia.tsx';
import { Icone } from '../comum/Icone.tsx';
import { type BaseDoCroqui, ir, voltar } from '../comum/rota.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { ajustarAoDesenho, criarCroqui, inserir, novoId } from '../dominio/croqui.ts';
import type { Croqui, Imagem, TipoDeCroqui } from '../dominio/tipos.ts';
import { comecarNoPainel } from '../editor/estado.ts';
import { comecarNaCategoria } from '../editor/paineis/Simbolos.tsx';
import { miniatura } from '../editor/salvamento.ts';
import { NOME_DO_TIPO } from './Inicio.tsx';

const g = { className: 'grosso' };
const f = { className: 'fino' };
const DESENHO: Record<TipoDeCroqui, ReactNode> = {
  interno: (
    <>
      <path {...g} d="M28 52H12V8h72v44H44M54 8v12M54 34v18M54 34h30" />
      <path {...f} d="M28 52V36a16 16 0 0 1 16 16M54 20h14a14 14 0 0 1-14 14M17 13h20v14H17zM17 18h20M60 41h18v6H60z" />
    </>
  ),
  via: (
    <>
      <path {...g} d="M0 20h34V0M62 0v20h34M96 42H62v18M34 60V42H0" />
      <path {...f} strokeDasharray="5 4" d="M0 31h30M66 31h30M48 0v16M48 46v14" />
    </>
  ),
  veiculo: (
    <>
      <path {...g} d="M10 20q0-8 9-8h58q9 0 9 10v16q0 10-9 10H19q-9 0-9-8z" />
      <path {...f} d="M28 17q-4 13 0 26M64 15q8 15 0 30M28 17q18-3 36-2M28 43q18 3 36 2M79 16v5M79 39v5" />
    </>
  ),
  corpo: (
    <path {...g} d="M48 5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM45 16v3q-9 0-10 5l-4 15 3 1 5-12v11l-1 17h5l5-16 5 16h5l-1-17V28l5 12 3-1-4-15q-1-5-10-5v-3" />
  ),
  trajetoria: (
    <>
      <path {...g} d="M78 4v52M84 4v52M78 4h6M78 56h6" />
      <path {...g} strokeDasharray="6 3" d="M10 48L78 22" />
      <path {...f} d="M10 48h44M34 48a24 24 0 0 0-1.6-8.6" />
      <circle {...g} cx="78" cy="22" r="3" />
      <circle {...g} cx="10" cy="48" r="3" />
    </>
  ),
  externo: (
    <>
      <path {...g} d="M22 6q5-3 8 2 6 0 5 6 4 4 0 8-1 6-6 5-4 4-8 0-6 1-6-5-5-4 0-8-1-6 5-6zM4 56q22-20 42-9t46-15M4 45q20-15 40-6t48-16" />
      <path {...f} d="M23 10v14M16 17h14M18 12l10 10M28 12L18 22M52 8h38M52 15h38M56 4v15M66 4v15M76 4v15M86 4v15" />
    </>
  ),
  branco: <path {...g} d="M30 5h26l12 12v38H30zM56 5v12h12" />,
};
const PRONTOS: readonly TipoDeCroqui[] = ['interno', 'via', 'veiculo', 'branco'];
/** Chegam na próxima fase. */
const EM_BREVE: readonly TipoDeCroqui[] = ['corpo', 'trajetoria', 'externo'];

/** Guarda o croqui novo com o próximo número livre e abre o editor no lugar desta tela. */
async function comecar(montar: (titulo: string) => Croqui | Promise<Croqui>, assunto: string): Promise<void> {
  try {
    const titulos = (await listarCroquis()).map((r) => r.titulo);
    const croqui = await montar(proximoTitulo(`Croqui 01: ${assunto}`, titulos));
    await salvarCroqui(croqui, miniatura(croqui));
    ir(`/croqui/${croqui.id}`, true);
  } catch (erro) {
    console.error(erro);
    avisar({ texto: erro instanceof Error && erro.message.startsWith('Não consegui') ? erro.message : 'Não consegui criar o croqui neste aparelho.', erro: true });
  }
}

function Cabecalho({ titulo, aoVoltar }: { titulo: string; aoVoltar: () => void }) {
  return (
    <header className="topo">
      <button className="so-icone" aria-label="Voltar" onClick={aoVoltar}>
        <Icone nome="voltar" />
      </button>
      <h1>{titulo}</h1>
    </header>
  );
}

function Tipos({ tipos, aoEscolher }: { tipos: readonly TipoDeCroqui[]; aoEscolher?: (tipo: TipoDeCroqui) => void }) {
  return (
    <div className="tipos">
      {tipos.map((tipo) => (
        <button key={tipo} disabled={!aoEscolher} onClick={() => aoEscolher?.(tipo)}>
          <svg viewBox="0 0 96 60" aria-hidden="true">
            {DESENHO[tipo]}
          </svg>
          {NOME_DO_TIPO[tipo]}
        </button>
      ))}
    </div>
  );
}

export function Novo() {
  const escolher = (tipo: TipoDeCroqui) => {
    if (tipo === 'interno' || tipo === 'via' || tipo === 'veiculo') ir(`/novo/${tipo}`, true);
    else void comecar((titulo) => criarCroqui(tipo, titulo), 'Local examinado');
  };
  return (
    <div className="tela">
      <Cabecalho titulo="Novo croqui" aoVoltar={() => voltar('/')} />
      <div className="coluna">
        <h2>O que você vai desenhar?</h2>
        <Tipos tipos={PRONTOS} aoEscolher={escolher} />
        <h2>Em breve</h2>
        <Tipos tipos={EM_BREVE} />
      </div>
    </div>
  );
}

/** Lado maior da foto, em metros. Só dá um tamanho razoável aos símbolos até a imagem ser calibrada. */
const LADO_DA_FOTO: Record<BaseDoCroqui, number> = { interno: 8, via: 40, veiculo: 5 };
const ASSUNTO: Record<BaseDoCroqui, string> = { interno: 'Local examinado', via: 'Via examinada', veiculo: 'Veículo examinado' };

/** Botão que abre a galeria ou a câmera e começa um croqui por cima da imagem escolhida. */
function MinhaFoto({ tipo }: { tipo: BaseDoCroqui }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [abrindo, setAbrindo] = useState(false);

  const comFoto = async (escolhido: File | undefined) => {
    if (!escolhido) return;
    setAbrindo(true);
    await comecar(async (titulo) => {
      const foto = await prepararFoto(escolhido);
      await guardarFoto(foto);
      await abrirFotos([foto.id]);
      const k = LADO_DA_FOTO[tipo] / Math.max(foto.largura, foto.altura);
      const [largura, altura] = [foto.largura * k, foto.altura * k];
      const imagem: Imagem = { id: novoId(), tipo: 'imagem', imagem: foto.id, x: largura / 2, y: altura / 2, giro: 0, largura, altura, opacidade: 1, perspectiva: false, travado: true };
      comecarNoPainel('calibrar');
      return ajustarAoDesenho(inserir(criarCroqui(tipo, titulo), [imagem]), AMBIENTE);
    }, ASSUNTO[tipo]);
    setAbrindo(false);
  };

  // No computador, a foto também pode ser arrastada da pasta para cá.
  const receber = useRef(comFoto);
  receber.current = comFoto;
  useEffect(() => {
    const soltou = (e: DragEvent) => {
      const foto = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!foto) return;
      e.preventDefault();
      void receber.current(foto);
    };
    document.addEventListener('drop', soltou);
    return () => document.removeEventListener('drop', soltou);
  }, []);

  return (
    <>
      <button disabled={abrindo} onClick={() => arquivo.current!.click()}>
        <Icone nome="foto" tamanho={18} /> {abrindo ? 'Abrindo…' : 'Minha foto ou planta'}
      </button>
      <input
        ref={arquivo}
        type="file"
        accept="image/*"
        hidden
        aria-label="Foto ou planta"
        onChange={(e) => {
          const escolhido = e.target.files?.[0];
          e.target.value = '';
          void comFoto(escolhido);
        }}
      />
    </>
  );
}

function Formulario({ tipo }: { tipo: BaseDoCroqui }) {
  const antes = <MinhaFoto tipo={tipo} />;
  switch (tipo) {
    case 'interno':
      return (
        <FormComodo
          antes={antes}
          aoCriar={(base, medidas, comMoveis) => {
            if (base.categoria) comecarNaCategoria(base.categoria);
            void comecar((titulo) => croquiDoComodo(base, medidas, comMoveis, titulo), base.titulo);
          }}
        />
      );
    case 'via':
      return (
        <FormVia
          antes={antes}
          aoCriar={(base, medidas) => {
            comecarNaCategoria(base.categoria ?? 'veiculos');
            void comecar((titulo) => croquiDaVia(base, medidas, titulo), base.titulo);
          }}
        />
      );
    case 'veiculo':
      return (
        <FormVeiculo
          antes={antes}
          aoCriar={(veiculo, vistas, medidas) => {
            comecarNaCategoria('veiculos');
            void comecar((titulo) => croquiDoVeiculo(veiculo, vistas, medidas, titulo), veiculo.titulo);
          }}
        />
      );
  }
}

export function EscolherBase({ tipo }: { tipo: BaseDoCroqui }) {
  return (
    <div className="tela">
      <Cabecalho titulo={NOME_DO_TIPO[tipo]} aoVoltar={() => ir('/novo', true)} />
      <div className="coluna">
        <h2>Escolha a base</h2>
        <Formulario tipo={tipo} />
      </div>
    </div>
  );
}
