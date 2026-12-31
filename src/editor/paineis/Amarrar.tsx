// Amarrar o vestígio a pontos fixos do local. O marcador vai sozinho para o lugar que as distâncias dizem.
import { useEffect, useRef, useState } from 'react';
import { Campo, CampoMedida, Escolha } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { rolarAte } from '../../comum/tela.ts';
import { acharReferencia, eixoDaReferencia, lugarEscolhido, lugaresPossiveis, nomeDoPonto, pontosMediveis, referenciasEmOrdem } from '../../dominio/amarracao.ts';
import { achar } from '../../dominio/croqui.ts';
import { distancia } from '../../dominio/geometria.ts';
import { casasDaCalculada, desenhoEmEscala } from '../../dominio/medidas.ts';
import { escreverMedida, type MedidaLida } from '../../dominio/numeros.ts';
import { metrosPorMm } from '../../dominio/escala.ts';
import type { Amarracao, Croqui, Referencia, Vestigio } from '../../dominio/tipos.ts';
import { alterar, desamarrar, escolherLugar, mudarAmarracao } from '../acoes.ts';
import { type Amarrando, mudar, useEditor } from '../estado.ts';
import { Origem } from './Origem.tsx';

export function Amarrar() {
  const croqui = useEditor((s) => s.croqui)!;
  const a = useEditor((s) => s.amarrando);
  const v = a ? achar(croqui, a.id) : undefined;
  // Ao voltar do desenho, o que falta preencher já aparece.
  const vez = useRef<HTMLDivElement>(null);
  const proximo = useRef<0 | 1 | null>(a ? (a.refs[1] && a.medidas[0] && !a.medidas[1] ? 1 : null) : null);
  useEffect(() => rolarAte(vez.current, true), []);
  if (!a || v?.tipo !== 'vestigio') return null;
  const pontos = referenciasEmOrdem(croqui.elementos);
  const [um, dois] = a.refs.map((id) => acharReferencia(croqui.elementos, id ?? undefined));
  const xy = a.tipo === 'coordenadas';
  const ao = um ? eixoDaReferencia(croqui.elementos, um).ao : 'folha';
  const outros = pontosMediveis(v);

  const marcar = (qual: 0 | 1) => {
    mudarAmarracao({ marcando: qual });
    mudar({ ferramenta: 'ponto-fixo', painel: null, inicio: null });
  };
  const usar = (qual: 0 | 1, id: string) => {
    const refs: Amarrando['refs'] = [...a.refs];
    // Tocar no ponto que já está na outra distância troca os dois.
    if (refs[1 - qual] === id) refs[1 - qual] = refs[qual]!;
    refs[qual] = id;
    mudarAmarracao({ refs });
  };
  const medir = (qual: 0 | 1, m: MedidaLida | null) => {
    if (m && m.valor > 10_000) return 'Confira: passa de 10 km.';
    const medidas: Amarrando['medidas'] = [...a.medidas];
    medidas[qual] = m;
    mudarAmarracao({ medidas });
    return null;
  };
  const escolha = (qual: 0 | 1, rotulo: string) => (
    <div className="ponto-fixo" role="group" aria-label={rotulo} ref={qual === proximo.current ? vez : undefined}>
      <span>{rotulo}</span>
      <div className="chips miudos">
        {pontos.map((r) => (
          <button key={r.id} aria-pressed={a.refs[qual] === r.id} aria-label={`${r.letra}: ${r.descricao}`} onClick={() => usar(qual, r.id)}>
            {r.letra}
          </button>
        ))}
        <button onClick={() => marcar(qual)}>
          <Icone nome="ponto-fixo" tamanho={18} /> {pontos.length > 0 ? 'Outro' : 'Marcar no desenho'}
        </button>
      </div>
    </div>
  );
  /** O nome do ponto fixo sai na legenda: melhor escrever logo, enquanto se pensa nele. */
  const nome = (r: Referencia) => (
    <Campo
      key={r.id}
      rotulo={`O que é o ponto ${r.letra}`}
      gravado={r.descricao}
      maximo={200}
      aoConfirmar={(texto) => {
        if (!texto.trim()) return 'Escreva o que é.';
        alterar(r.id, { descricao: texto.trim() });
        return null;
      }}
    />
  );
  const campo = (qual: 0 | 1, rotulo: string) => (
    <CampoMedida key={`${a.id}-${qual}`} rotulo={rotulo} valor={a.medidas[qual]} exemplo="ex.: 2,35" aoDefinir={(m) => medir(qual, m)} aoLimpar={() => void medir(qual, null)} />
  );

  return (
    <div className="formulario">
      <Escolha
        rotulo="Como você mediu"
        opcoes={[['triangulacao', 'Triangulação'], ['coordenadas', 'Coordenadas x, y']]}
        valor={a.tipo}
        aoMudar={(tipo) => mudarAmarracao({ tipo })}
      />
      {xy ? (
        <>
          {escolha(0, 'Ponto de partida')}
          {um && (
            <div className="dupla">
              {campo(0, { parede: 'x, ao longo da parede', via: 'x, ao longo da via', folha: 'x, na horizontal' }[ao])}
              {campo(1, { parede: 'y, perpendicular', via: 'y, perpendicular', folha: 'y, na vertical' }[ao])}
              {nome(um)}
            </div>
          )}
        </>
      ) : (
        <>
          {escolha(0, 'Primeiro ponto fixo')}
          {um && (
            <div className="dupla">
              {campo(0, `Distância até ${um.letra}`)}
              {nome(um)}
            </div>
          )}
          {um && escolha(1, 'Segundo ponto fixo')}
          {um && dois && (
            <div className="dupla">
              {campo(1, `Distância até ${dois.letra}`)}
              {nome(dois)}
            </div>
          )}
        </>
      )}
      <Situacao croqui={croqui} v={v} a={a} />
      {outros.length > 0 && (
        <div className="campo">
          <label htmlFor="ponto-medido">Onde a trena encostou no objeto</label>
          <div className="entrada">
            <select id="ponto-medido" value={a.ponto} onChange={(ev) => mudarAmarracao({ ponto: ev.target.value as Amarracao['ponto'] })}>
              {(['c', ...outros] as const).map((p) => (
                <option key={p} value={p}>
                  {nomeDoPonto(v, p)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      <Origem origem={a.origem} fonte={a.fonte} aoMudar={(origem, fonte) => mudarAmarracao({ origem, fonte })} />
      {v.amarracao && (
        <button className="discreto" onClick={desamarrar}>
          Tirar a amarração
        </button>
      )}
    </div>
  );
}

const aparecer = (aviso: HTMLElement | null): void => rolarAte(aviso);

/** Diz o que aconteceu com o marcador e, se as distâncias forem impossíveis, por quê. */
function Situacao({ croqui, v, a }: { croqui: Croqui; v: Vestigio; a: Amarrando }) {
  const { amarracao } = v;
  const [antes] = useState(amarracao);
  if (!amarracao) {
    return <p className="nota">{a.refs[0] ? 'Com as duas medidas, o marcador vai sozinho para o lugar.' : 'Ponto fixo é o que não sai do lugar: canto de parede, poste, meio-fio.'}</p>;
  }
  if (!desenhoEmEscala(croqui)) {
    return (
      <div className="caixa" ref={amarracao === antes ? null : aparecer}>
        <Icone nome="escala" />
        <div>
          <p>
            <b>Amarração guardada.</b> Como o croqui está sem escala, o marcador não vai sozinho para o lugar: arraste-o.
          </p>
          <button className="secundario" onClick={() => mudar({ painel: 'escala', selecao: [], amarrando: null })}>
            Ver o que falta para ter escala
          </button>
        </div>
      </div>
    );
  }
  const lugares = lugaresPossiveis(croqui.elementos, amarracao);
  const [r1, r2] = amarracao.refs.map((id) => acharReferencia(croqui.elementos, id));
  if (lugares && !Array.isArray(lugares) && r1 && r2) {
    const entre = `≈${escreverMedida(distancia(r1, r2), casasDaCalculada(metrosPorMm(croqui.folha)))}`;
    const [d1, d2] = amarracao.medidas.map((m) => escreverMedida(m.valor, m.casas));
    const [longa, curta] = lugares.porque === 'longa' && lugares.qual === 1 ? [`${d2} de ${r2.letra}`, `${d1} de ${r1.letra}`] : [`${d1} de ${r1.letra}`, `${d2} de ${r2.letra}`];
    return (
      <div className="caixa alerta" role="alert" ref={aparecer}>
        <Icone nome="alerta" />
        <div>
          <p>
            <b>Distâncias impossíveis.</b>{' '}
            {lugares.porque === 'mesmo-ponto'
              ? `${r1.letra} e ${r2.letra} estão no mesmo lugar do desenho.`
              : `No desenho, ${r1.letra} e ${r2.letra} estão a ${entre} um do outro. `}
            {lugares.porque === 'curtas' && `Com ${d1} e ${d2}, as medidas não se encontram.`}
            {lugares.porque === 'longa' && `Um ponto a ${longa} não pode estar a ${curta}.`}
          </p>
          <p>Confira as medidas e o lugar dos pontos fixos. Enquanto isso, o croqui fica sem barra de escala.</p>
        </div>
      </div>
    );
  }
  if (!Array.isArray(lugares)) return null;
  if (lugarEscolhido(croqui.elementos, amarracao) === null) {
    return (
      <div className="caixa amarela" role="status" ref={aparecer}>
        <Icone nome="amarrar" />
        <p>
          <b>{lugares.length === 2 ? 'Dois lugares' : 'Quatro lugares'} têm essas medidas.</b> Escolha o certo, no desenho.
        </p>
      </div>
    );
  }
  return (
    <div className="caixa certo" role="status">
      <Icone nome="pronto" />
      <div>
        <p>
          <b>Marcador no lugar.</b>
          {lugares.length > 1 && ' Se for do outro lado, escolha o outro no desenho.'}
        </p>
        {lugares.length === 2 && (
          <button className="secundario" onClick={() => escolherLugar(1 - amarracao.posicao!)}>
            Trocar de lado
          </button>
        )}
      </div>
    </div>
  );
}
