// Formulário do que está selecionado.
import type { ReactNode } from 'react';
import { acharSimbolo, simbolos } from '../../biblioteca/biblioteca.ts';
import { Campo, CampoGiro, CampoTamanho, CampoTexto, Escolha, Interruptor } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { amarradosEm, textoDaAmarracao } from '../../dominio/amarracao.ts';
import { calibracoesDe } from '../../dominio/calibracao.ts';
import { achar } from '../../dominio/croqui.ts';
import { comprimento, prenderNaParede } from '../../dominio/paredes.ts';
import {
  type Abertura,
  type Cor,
  type Croqui,
  doTipo,
  type Elemento,
  type EspessuraDeLinha,
  type Forma,
  type Imagem,
  type Linha,
  type Norte,
  type Parede,
  type Referencia,
  type SimboloNoCroqui,
  type Texto,
  type Vestigio,
  type Via,
} from '../../dominio/tipos.ts';
import { definirNumero } from '../../dominio/vestigios.ts';
import { abrirAmarracao, alterar, comecarCalibracao, definirPerspectiva, distanciasDoCanto, numerar, ordenar, pronto, tirarNumero, travar, vaoLivre } from '../acoes.ts';
import { croquiVisivel, gravar, useEditor } from '../estado.ts';
import { telaLarga } from '../vista.ts';
import { FormMedida } from './FormMedida.tsx';
import { FormViaNoCroqui } from './FormViaNoCroqui.tsx';

const NOME_DA_VIA: Record<Via['forma'], string> = { reta: 'Via', curva: 'Curva', cruzamento: 'Cruzamento', t: 'Entroncamento', rotatoria: 'Rotatória' };

export function nomeDoElemento(e: Elemento): string {
  switch (e.tipo) {
    case 'parede':
      return 'Parede';
    case 'abertura':
    case 'simbolo':
      return acharSimbolo(e.simbolo)?.nome ?? 'Símbolo';
    case 'vestigio':
      return `Vestígio ${e.numero}`;
    case 'cota':
      return 'Medida';
    case 'linha':
      return e.livre ? 'Desenho à mão' : e.seta === 'nenhuma' ? 'Linha' : 'Seta';
    case 'forma':
      return e.forma === 'retangulo' ? 'Retângulo' : 'Elipse';
    case 'texto':
      return 'Texto';
    case 'norte':
      return 'Seta de norte';
    case 'imagem':
      return 'Foto ou planta';
    case 'via':
      return NOME_DA_VIA[e.forma];
    case 'referencia':
      return `Ponto fixo ${e.letra}`;
  }
}

export function Editar() {
  const croqui = useEditor(croquiVisivel);
  const selecao = useEditor((s) => s.selecao);
  if (!croqui) return null;
  const e = selecao.length === 1 ? achar(croqui, selecao[0]!) : undefined;
  if (!e) return <p className="nota">{selecao.length} objetos selecionados. Arraste para mover todos juntos.</p>;
  if (e.travado) return <p className="nota">Está travado. Toque em Destravar para poder mudar.</p>;
  return (
    <div className="formulario" key={e.id}>
      <Formulario croqui={croqui} e={e} />
    </div>
  );
}

function Formulario({ croqui, e }: { croqui: Croqui; e: Elemento }) {
  switch (e.tipo) {
    case 'parede':
      return <FormParede croqui={croqui} e={e} />;
    case 'abertura':
      return <FormAbertura croqui={croqui} e={e} />;
    case 'simbolo':
      return <FormSimbolo e={e} />;
    case 'vestigio':
      return <FormVestigio croqui={croqui} e={e} />;
    case 'cota':
      return <FormMedida croqui={croqui} e={e} />;
    case 'linha':
      return <FormLinha e={e} />;
    case 'forma':
      return <FormForma e={e} />;
    case 'texto':
      return <FormTexto e={e} />;
    case 'norte':
      return <FormNorte e={e} />;
    case 'imagem':
      return <FormImagem croqui={croqui} e={e} />;
    case 'via':
      return <FormViaNoCroqui croqui={croqui} e={e} />;
    case 'referencia':
      return <FormReferencia croqui={croqui} e={e} />;
  }
}

const Dupla = ({ children }: { children: ReactNode }) => <div className="dupla">{children}</div>;

function Ordem() {
  return (
    <Dupla>
      <button className="secundario" onClick={() => ordenar('frente')}>
        <Icone nome="frente" /> Para frente
      </button>
      <button className="secundario" onClick={() => ordenar('tras')}>
        <Icone nome="tras" /> Para trás
      </button>
    </Dupla>
  );
}

function FormParede({ croqui, e }: { croqui: Croqui; e: Parede }) {
  return (
    <>
      <FormMedida croqui={croqui} e={e} />
      <Interruptor rotulo="Mostrar a medida na imagem" ligado={e.mostrarMedida} aoMudar={(mostrarMedida) => alterar(e.id, { mostrarMedida })} />
      <CampoTamanho
        rotulo="Espessura da parede"
        valor={e.espessura}
        aoDefinir={(espessura) => {
          if (espessura < 0.02 || espessura > 2) return 'Digite de 0,02 a 2.';
          alterar(e.id, { espessura });
          return null;
        }}
      />
    </>
  );
}

const DE_PAREDE = simbolos.filter((s) => s.encaixe);

function FormAbertura({ croqui, e }: { croqui: Croqui; e: Abertura }) {
  const w = achar(croqui, e.parede) as Parede | undefined;
  const porta = acharSimbolo(e.simbolo)?.encaixe === 'porta';
  if (!w) return null;
  const mover = (posicao: number): string | null => {
    const presa = prenderNaParede(w, posicao, e.largura);
    if (Math.abs(presa - posicao) > 0.001) return 'Não cabe na parede.';
    const livre = vaoLivre(croqui, w, posicao, e.largura, e.id);
    if (livre === null || Math.abs(livre - posicao) > 0.001) return 'Já há outra porta ou janela aí.';
    alterar(e.id, { posicao });
    return null;
  };
  return (
    <>
      <div className="campo">
        <label htmlFor="tipo-da-abertura">Tipo</label>
        <div className="entrada">
          <select id="tipo-da-abertura" value={e.simbolo} onChange={(ev) => alterar(e.id, { simbolo: ev.target.value })}>
            {DE_PAREDE.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </div>
      </div>
      <CampoTamanho
        rotulo="Largura do vão"
        valor={e.largura}
        aoDefinir={(largura) => {
          if (largura < 0.2 || largura > comprimento(w)) return 'Não cabe na parede.';
          const posicao = vaoLivre(croqui, w, e.posicao, largura, e.id);
          if (posicao === null) return 'Não cabe: há outra porta ou janela perto.';
          alterar(e.id, { largura, posicao });
          return null;
        }}
      />
      <Dupla>
        {distanciasDoCanto(croqui, e).map((canto) => (
          <CampoTamanho key={canto.nome} rotulo={`Até o canto ${canto.nome}`} valor={canto.distancia} aoDefinir={(d) => mover(canto.posicao(d))} />
        ))}
      </Dupla>
      {porta && <Interruptor rotulo="Abre para fora do cômodo" ligado={e.paraFora} aoMudar={(paraFora) => alterar(e.id, { paraFora })} />}
      {porta && <Interruptor rotulo="Dobradiça do outro lado" ligado={e.espelhar} aoMudar={(espelhar) => alterar(e.id, { espelhar })} />}
    </>
  );
}

function TamanhoDoSimbolo({ e }: { e: SimboloNoCroqui | Vestigio }) {
  const s = e.simbolo === null ? undefined : acharSimbolo(e.simbolo);
  const definir = (campo: 'largura' | 'altura') => (valor: number) => {
    if (valor > 100) return 'Grande demais.';
    const f = valor / e[campo];
    alterar(e.id, s?.proporcional ? { largura: e.largura * f, altura: e.altura * f } : { [campo]: valor });
    return null;
  };
  return (
    <>
      <Dupla>
        <CampoTamanho rotulo="Largura" valor={e.largura} aoDefinir={definir('largura')} />
        <CampoTamanho rotulo="Comprimento" valor={e.altura} aoDefinir={definir('altura')} />
      </Dupla>
      <CampoGiro valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro: ((giro % 360) + 360) % 360 })} />
      {(s?.espelhavel ?? true) && <Interruptor rotulo="Espelhar" ligado={e.espelhar} aoMudar={(espelhar) => alterar(e.id, { espelhar })} />}
    </>
  );
}

function FormSimbolo({ e }: { e: SimboloNoCroqui }) {
  return (
    <>
      <TamanhoDoSimbolo e={e} />
      <button className="secundario" onClick={() => numerar(e.id)}>
        <Icone nome="vestigio" /> Numerar e pôr na legenda
      </button>
      <Ordem />
    </>
  );
}

function FormVestigio({ croqui, e }: { croqui: Croqui; e: Vestigio }) {
  return (
    <>
      <CampoTexto rotulo="Descrição na legenda" valor={e.descricao} maximo={200} semQuebra aoMudar={(descricao) => alterar(e.id, { descricao: descricao.trim() })} />
      <Campo
        rotulo="Número da plaqueta"
        teclado="numeric"
        gravado={String(e.numero)}
        maximo={3}
        aoConfirmar={(texto) => {
          const numero = Number(texto.trim());
          if (!Number.isInteger(numero) || numero < 1 || numero > 999) return 'Digite um número de 1 a 999.';
          const novo = definirNumero(croqui, e.id, numero);
          if (!novo) return `Já existe um vestígio ${numero}.`;
          gravar(novo);
          return null;
        }}
      />
      {croqui.numeracaoTravada && <p className="nota">A numeração está travada: nenhum número muda sozinho.</p>}
      {e.amarracao ? (
        <div className="caixa">
          <Icone nome="amarrar" />
          <div>
            <p>{textoDaAmarracao(croqui.elementos, e)}</p>
            <button className="secundario" onClick={() => abrirAmarracao(e.id)}>
              Mudar a amarração
            </button>
          </div>
        </div>
      ) : (
        <button className="secundario" onClick={() => abrirAmarracao(e.id)}>
          <Icone nome="amarrar" /> Amarrar a pontos fixos
        </button>
      )}
      {e.simbolo !== null && <TamanhoDoSimbolo e={e} />}
      {e.simbolo !== null && !acharSimbolo(e.simbolo)?.vestigio && (
        <button className="discreto" onClick={() => tirarNumero(e.id)}>
          Tirar o número e a legenda
        </button>
      )}
      {!telaLarga() && (
        <button className="discreto" onClick={() => (travar(), pronto())}>
          Travar no lugar
        </button>
      )}
    </>
  );
}

const CORES: readonly (readonly [Cor, string])[] = [
  ['preto', 'Preto'],
  ['cinza', 'Cinza'],
  ['vermelho', 'Vermelho'],
  ['azul', 'Azul'],
];
const ESPESSURAS: readonly (readonly [EspessuraDeLinha, string])[] = [
  ['fina', 'Fina'],
  ['media', 'Média'],
  ['grossa', 'Grossa'],
];

function Traco({ e }: { e: Linha | Forma }) {
  return (
    <>
      <Escolha rotulo="Cor" opcoes={CORES} valor={e.cor} aoMudar={(cor) => alterar(e.id, { cor })} />
      <Escolha rotulo="Espessura" opcoes={ESPESSURAS} valor={e.espessura} aoMudar={(espessura) => alterar(e.id, { espessura })} />
      <Interruptor rotulo="Tracejada" ligado={e.tracejada} aoMudar={(tracejada) => alterar(e.id, { tracejada })} />
    </>
  );
}

function FormLinha({ e }: { e: Linha }) {
  return (
    <>
      <Escolha
        rotulo="Ponta"
        opcoes={[['nenhuma', 'Sem seta'], ['fim', 'Seta no fim'], ['ambas', 'Duas setas']]}
        valor={e.seta}
        aoMudar={(seta) => alterar(e.id, { seta })}
      />
      <Traco e={e} />
      <Ordem />
    </>
  );
}

function FormForma({ e }: { e: Forma }) {
  return (
    <>
      <Escolha
        rotulo="Fundo"
        opcoes={[['nenhum', 'Sem fundo'], ['branco', 'Branco'], ['cinza', 'Cinza'], ['hachura', 'Riscado']]}
        valor={e.fundo}
        aoMudar={(fundo) => alterar(e.id, { fundo })}
      />
      <Traco e={e} />
      <Dupla>
        <CampoTamanho rotulo="Largura" valor={e.largura} aoDefinir={(largura) => alterar(e.id, { largura })} />
        <CampoTamanho rotulo="Comprimento" valor={e.altura} aoDefinir={(altura) => alterar(e.id, { altura })} />
      </Dupla>
      <CampoGiro valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro })} />
      <Ordem />
    </>
  );
}

function FormTexto({ e }: { e: Texto }) {
  return (
    <>
      <CampoTexto rotulo="Texto" valor={e.texto} maximo={500} foco={e.texto === 'Texto'} aoMudar={(texto) => alterar(e.id, { texto: texto.trimEnd() || 'Texto' })} />
      <Escolha
        rotulo="Tamanho"
        opcoes={[['pequeno', 'Pequeno'], ['normal', 'Normal'], ['grande', 'Grande']]}
        valor={e.tamanho}
        aoMudar={(tamanho) => alterar(e.id, { tamanho })}
      />
      <Interruptor rotulo="Negrito" ligado={e.negrito} aoMudar={(negrito) => alterar(e.id, { negrito })} />
      <CampoGiro valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro })} />
    </>
  );
}

function FormNorte({ e }: { e: Norte }) {
  const lado = ({ 0: 'cima', 90: 'direita', 180: 'baixo', 270: 'esquerda' } as Record<number, string>)[e.giro] ?? '';
  return (
    <>
      <Escolha
        rotulo="Para onde fica o norte"
        opcoes={[['cima', 'Cima'], ['direita', 'Direita'], ['baixo', 'Baixo'], ['esquerda', 'Esquerda']]}
        valor={lado}
        aoMudar={(v) => alterar(e.id, { giro: { cima: 0, direita: 90, baixo: 180, esquerda: 270 }[v] })}
      />
      <CampoGiro rotulo="Ou o ângulo exato" valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro: ((giro % 360) + 360) % 360 })} />
    </>
  );
}

function FormReferencia({ croqui, e }: { croqui: Croqui; e: Referencia }) {
  const amarrados = amarradosEm(croqui, e.id).map((v) => v.numero).sort((a, b) => a - b);
  const novo = /^Ponto fixo [A-Z]+$/.test(e.descricao);
  return (
    <>
      <CampoTexto rotulo="O que é este ponto" valor={e.descricao} maximo={200} semQuebra foco={novo} aoMudar={(d) => alterar(e.id, { descricao: d.trim() || `Ponto fixo ${e.letra}` })} />
      <Campo
        rotulo="Letra"
        gravado={e.letra}
        maximo={2}
        aoConfirmar={(texto) => {
          const letra = texto.trim().toUpperCase();
          if (!/^[A-Z]{1,2}$/.test(letra)) return 'Digite uma ou duas letras.';
          if (doTipo(croqui.elementos, 'referencia').some((r) => r.id !== e.id && r.letra === letra)) return `Já existe um ponto ${letra}.`;
          alterar(e.id, { letra });
          return null;
        }}
      />
      <p className="nota">
        {amarrados.length > 0
          ? `Amarrados a ele: ${amarrados.length > 1 ? 'vestígios' : 'vestígio'} ${amarrados.join(', ')}. Se ele mudar de lugar, o marcador acompanha.`
          : 'A letra e a descrição saem na legenda. Para usar, toque em um vestígio e em Amarrar.'}
      </p>
    </>
  );
}

function FormImagem({ croqui, e }: { croqui: Croqui; e: Imagem }) {
  const valor = e.opacidade > 0.85 ? '1' : e.opacidade > 0.55 ? '0.7' : '0.4';
  return (
    <>
      <Escolha
        rotulo="Força da imagem"
        opcoes={[['1', 'Normal'], ['0.7', 'Clara'], ['0.4', 'Bem clara']]}
        valor={valor}
        aoMudar={(v) => alterar(e.id, { opacidade: Number(v) })}
      />
      <Interruptor rotulo="Foto em perspectiva" detalhe="Tirada em pé ou inclinada: fica sem escala" ligado={e.perspectiva} aoMudar={definirPerspectiva} />
      {!e.perspectiva && (
        <button className="secundario" onClick={comecarCalibracao}>
          <Icone nome="calibrar" /> {calibracoesDe(croqui.elementos, e).length > 0 ? 'Marcar outra distância' : 'Marcar dois pontos para ter escala'}
        </button>
      )}
      <CampoGiro valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro })} />
    </>
  );
}
