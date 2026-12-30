// O que abre na gaveta do celular ou na coluna direita do computador.
import { type ReactNode, useState } from 'react';
import { CampoTexto, Escolha } from '../comum/campos.tsx';
import { FormComodo } from '../comum/FormComodo.tsx';
import { FormDados } from '../comum/FormDados.tsx';
import { FormVia } from '../comum/FormVia.tsx';
import { ir } from '../comum/rota.ts';
import { Icone, type NomeDoIcone } from '../comum/Icone.tsx';
import { achar } from '../dominio/croqui.ts';
import { abrirPainel, colocarComodo, colocarNorte, colocarTexto, colocarVia, fecharEdicao, limparTudo, pronto, usarFerramenta } from './acoes.ts';
import { croquiAtual, type FerramentaDeDesenho, gravar, mudar, type Painel as NomeDoPainel, useEditor } from './estado.ts';
import { Editar, nomeDoElemento } from './paineis/Editar.tsx';
import { Amarrar } from './paineis/Amarrar.tsx';
import { Calibrar } from './paineis/Calibrar.tsx';
import { PainelDaGrade, PainelDeGirar } from './paineis/Grade.tsx';
import { Camadas, ListaDeVestigios, SituacaoDaEscala } from './paineis/Listas.tsx';
import { NovoVestigio, Simbolos } from './paineis/Simbolos.tsx';

const TITULO: Record<Exclude<NomeDoPainel, 'editar' | 'amarrar'>, string> = {
  simbolos: 'Símbolos',
  vestigio: 'Qual vestígio?',
  lista: 'Vestígios',
  camadas: 'Camadas',
  escala: 'Escala',
  desenho: 'Desenhar',
  mais: 'Mais',
  comodo: 'Cômodo ou via',
  calibrar: 'Foto ou planta',
  titulo: 'Título do croqui',
  grade: 'Grade',
  girar: 'Girar o desenho',
  dados: 'Dados do caso',
};

function BotaoDaGrade({ icone, nome, fazer }: { icone: NomeDoIcone; nome: string; fazer: () => void }) {
  return (
    <button className="cartao com-icone" onClick={fazer}>
      <Icone nome={icone} tamanho={30} />
      {nome}
    </button>
  );
}

const DESENHOS: readonly [FerramentaDeDesenho, NomeDoIcone, string][] = [
  ['linha', 'linha', 'Linha'],
  ['seta', 'seta', 'Seta'],
  ['seta-curva', 'curva', 'Seta em curva'],
  ['livre', 'livre', 'Mão livre'],
  ['retangulo', 'retangulo', 'Retângulo'],
  ['elipse', 'elipse', 'Elipse'],
  ['muro', 'muro', 'Muro'],
  ['cerca', 'cerca', 'Cerca'],
  ['defensa', 'defensa', 'Defensa metálica'],
  ['pneu', 'pneu', 'Marca de pneu'],
  ['sulco', 'sulco', 'Sulco no piso'],
];

function Mais({ larga }: { larga: boolean }) {
  const { id, tipo } = useEditor((s) => s.croqui)!;
  const textoNaBarra = larga || tipo === 'veiculo';
  return (
    <div className="grade">
      {!textoNaBarra && <BotaoDaGrade icone="texto" nome="Texto" fazer={() => colocarTexto()} />}
      {!larga && <BotaoDaGrade icone="desenho" nome="Desenho" fazer={() => abrirPainel('desenho')} />}
      <BotaoDaGrade icone="norte" nome="Norte" fazer={colocarNorte} />
      <BotaoDaGrade icone="escala" nome="Escala" fazer={() => abrirPainel('escala')} />
      {!larga && <BotaoDaGrade icone="lista" nome="Vestígios" fazer={() => abrirPainel('lista')} />}
      {!larga && <BotaoDaGrade icone="camadas" nome="Camadas" fazer={() => abrirPainel('camadas')} />}
      {larga && tipo !== 'via' && <BotaoDaGrade icone="ponto-fixo" nome="Ponto fixo" fazer={() => usarFerramenta('ponto-fixo')} />}
      <BotaoDaGrade icone="comodo" nome="Cômodo ou via" fazer={() => abrirPainel('comodo')} />
      <BotaoDaGrade
        icone="varios"
        nome="Escolher vários"
        fazer={() => {
          pronto();
          mudar({ varios: true });
        }}
      />
      <BotaoDaGrade icone="grade" nome="Grade" fazer={() => abrirPainel('grade')} />
      <BotaoDaGrade icone="girar" nome="Girar o desenho" fazer={() => abrirPainel('girar')} />
      <BotaoDaGrade icone="dados" nome="Dados do caso" fazer={() => abrirPainel('dados')} />
      <BotaoDaGrade icone="cubo" nome="Ver em 3D" fazer={() => ir(`/croqui/${id}/3d`)} />
      <BotaoDaGrade icone="limpar" nome="Limpar tudo" fazer={limparTudo} />
    </div>
  );
}

function Titulo() {
  const croqui = useEditor((s) => s.croqui)!;
  return (
    <>
      <CampoTexto rotulo="Sai embaixo do desenho" valor={croqui.titulo} semQuebra aoMudar={(titulo) => gravar({ ...croqui, titulo: titulo.trim() })} />
      <p className="nota">O que vem antes dos dois-pontos sai em negrito.</p>
    </>
  );
}

function DadosDoCaso() {
  const croqui = useEditor((s) => s.croqui)!;
  return (
    <>
      <FormDados dados={croqui.dados} aoMudar={(dados) => gravar({ ...croquiAtual(), dados })} />
      <p className="nota">Saem só no PDF. Ficam neste aparelho e no arquivo .croqui: ao enviar o arquivo, eles vão junto.</p>
    </>
  );
}

function OutraBase() {
  const { tipo } = useEditor((s) => s.croqui)!;
  const [base, setBase] = useState<'comodo' | 'via'>(tipo === 'via' ? 'via' : 'comodo');
  return (
    <>
      <Escolha rotulo="O que colocar" opcoes={[['comodo', 'Cômodo'], ['via', 'Via']]} valor={base} aoMudar={setBase} />
      {base === 'comodo' ? <FormComodo previa={false} textoDoBotao="Colocar ao lado" aoCriar={colocarComodo} /> : <FormVia previa={false} textoDoBotao="Colocar abaixo" aoCriar={colocarVia} />}
    </>
  );
}

function Desenhar() {
  const { tipo } = useEditor((s) => s.croqui)!;
  return (
    <div className="grade">
      {DESENHOS.map(([id, icone, nome]) => (
        <BotaoDaGrade key={id} icone={icone} nome={nome} fazer={() => usarFerramenta(id)} />
      ))}
      {/* Nesses croquis a parede é rara e não ocupa lugar na barra. */}
      {(tipo === 'via' || tipo === 'veiculo') && <BotaoDaGrade icone="parede" nome="Parede" fazer={() => usarFerramenta('parede')} />}
    </div>
  );
}

export function ConteudoDoPainel({ painel, larga }: { painel: NomeDoPainel; larga: boolean }): ReactNode {
  switch (painel) {
    case 'simbolos':
      return <Simbolos />;
    case 'vestigio':
      return <NovoVestigio />;
    case 'lista':
      return <ListaDeVestigios />;
    case 'camadas':
      return <Camadas />;
    case 'escala':
      return <SituacaoDaEscala />;
    case 'desenho':
      return <Desenhar />;
    case 'mais':
      return <Mais larga={larga} />;
    case 'comodo':
      return <OutraBase />;
    case 'amarrar':
      return <Amarrar />;
    case 'calibrar':
      return <Calibrar />;
    case 'titulo':
      return <Titulo />;
    case 'grade':
      return <PainelDaGrade />;
    case 'girar':
      return <PainelDeGirar />;
    case 'dados':
      return <DadosDoCaso />;
    case 'editar':
      return <Editar />;
  }
}

function useTituloDoPainel(painel: NomeDoPainel | null): string {
  return useEditor((s) => {
    if (painel !== 'editar' && painel !== 'amarrar') return painel ? TITULO[painel] : '';
    const e = s.croqui && s.selecao.length === 1 ? achar(s.croqui, s.selecao[0]!) : undefined;
    if (painel === 'amarrar') return e?.tipo === 'vestigio' ? `Amarrar o vestígio ${e.numero}` : 'Amarrar';
    return e ? nomeDoElemento(e) : 'Seleção';
  });
}

/** Gaveta que sobe de baixo, no celular. */
export function Gaveta({ painel }: { painel: NomeDoPainel }) {
  const titulo = useTituloDoPainel(painel);
  const edicao = painel === 'editar' || painel === 'amarrar';
  return (
    <section className={`gaveta gaveta-${painel}`} aria-label={titulo}>
      <header>
        <h2>{titulo}</h2>
        {edicao ? (
          <button className="principal curto" onClick={fecharEdicao}>
            <Icone nome="pronto" tamanho={20} /> Pronto
          </button>
        ) : (
          <button className="so-icone" aria-label="Fechar" onClick={() => mudar({ painel: null })}>
            <Icone nome="fechar" />
          </button>
        )}
      </header>
      <div className="conteudo" key={painel}>
        <ConteudoDoPainel painel={painel} larga={false} />
      </div>
    </section>
  );
}

const ABAS = [
  ['simbolos', 'Símbolos'],
  ['lista', 'Vestígios'],
  ['camadas', 'Camadas'],
] as const;
type Aba = (typeof ABAS)[number][0];
let ultimaAba: Aba = 'simbolos';

/** Coluna da direita, no computador. Sempre aberta. */
export function Lado() {
  const painel = useEditor((s) => s.painel);
  const titulo = useTituloDoPainel(painel);
  const aba = ABAS.find(([id]) => id === painel)?.[0];
  if (aba) ultimaAba = aba;
  const emAba = painel === null || aba !== undefined;
  const mostrado = painel ?? ultimaAba;
  return (
    <aside className="lado" aria-label={emAba ? 'Painel' : titulo}>
      {emAba ? (
        <div className="abas" role="tablist">
          {ABAS.map(([id, nome]) => (
            <button key={id} role="tab" aria-selected={mostrado === id} onClick={() => abrirPainel(id)}>
              {nome}
            </button>
          ))}
        </div>
      ) : (
        <header>
          <h2>{titulo}</h2>
          <button className="so-icone" aria-label="Fechar" onClick={() => (painel === 'editar' || painel === 'amarrar' ? (fecharEdicao(), pronto()) : mudar({ painel: null }))}>
            <Icone nome="fechar" />
          </button>
        </header>
      )}
      <div className="conteudo" key={mostrado}>
        <ConteudoDoPainel painel={mostrado} larga />
      </div>
    </aside>
  );
}
