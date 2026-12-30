// Formulário de uma via já colocada no croqui.
import { useState } from 'react';
import { CampoGiro, CampoMedida, Escolha, Interruptor } from '../../comum/campos.tsx';
import { FONTE_PENDENTE } from '../../dominio/medidas.ts';
import type { Croqui, Medida, MedidaDaVia, Via } from '../../dominio/tipos.ts';
import { medidasQueDefinem, nomeDaMedida, podeTerCanteiro } from '../../dominio/vias.ts';
import { alterar, definirMedidaDaVia } from '../acoes.ts';
import { Origem } from './Origem.tsx';

const FAIXAS = [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']] as const;

export function FormViaNoCroqui({ croqui, e }: { croqui: Croqui; e: Via }) {
  const campos = medidasQueDefinem(e);
  const lida = (campo: MedidaDaVia) => {
    const m = e.medidas[campo];
    return m && m.tipo !== 'calculada' ? m : null;
  };
  const digitadas = campos.flatMap((campo) => lida(campo) ?? []);
  const informada = digitadas.find((m) => m.tipo === 'informada');
  const [escolha, setEscolha] = useState({ origem: informada ? ('informada' as const) : ('aferida' as const), fonte: informada?.fonte ?? FONTE_PENDENTE } as {
    origem: 'aferida' | 'informada';
    fonte: string;
  });
  const comOrigem = (m: { valor: number; casas: number }, { origem, fonte } = escolha): Medida =>
    origem === 'informada' ? { tipo: 'informada', valor: m.valor, casas: m.casas, fonte } : { tipo: 'aferida', valor: m.valor, casas: m.casas };

  const mudarOrigem = (origem: 'aferida' | 'informada', fonte: string) => {
    setEscolha({ origem, fonte });
    const medidas = Object.fromEntries(Object.entries(e.medidas).map(([campo, m]) => [campo, m.tipo === 'calculada' ? m : comOrigem(m, { origem, fonte })]));
    alterar(e.id, { medidas });
  };
  const definir = (campo: MedidaDaVia, valor: { valor: number; casas: number }) => {
    if (valor.valor < 0.3 || valor.valor > 1000) return 'Digite de 0,30 a 1000.';
    definirMedidaDaVia(e.id, campo, comOrigem(valor));
    return null;
  };

  return (
    <>
      <div className="dupla">
        {campos.map((campo) => (
          <CampoMedida
            key={campo}
            rotulo={nomeDaMedida(e, campo)}
            valor={lida(campo)}
            exemplo="ex.: 7,20"
            aoDefinir={(m) => definir(campo, m)}
            aoLimpar={() => definirMedidaDaVia(e.id, campo, { tipo: 'calculada' })}
          />
        ))}
      </div>
      {!croqui.emEscala && digitadas.length === 0 && <p className="nota">Sem as medidas, o tamanho da via é só ilustrativo.</p>}
      <Origem origem={escolha.origem} fonte={escolha.fonte} aoMudar={mudarOrigem} />
      <Interruptor rotulo="Mostrar as medidas na imagem" ligado={e.mostrarMedidas} aoMudar={(mostrarMedidas) => alterar(e.id, { mostrarMedidas })} />
      <Escolha
        rotulo="Ao lado da pista"
        opcoes={[['nenhuma', 'Nada'], ['calcada', 'Calçada'], ['acostamento', 'Acostamento']]}
        valor={e.beira}
        aoMudar={(beira) => alterar(e.id, { beira })}
      />
      {podeTerCanteiro(e) && (
        <Interruptor
          rotulo="Canteiro central"
          detalhe="Separa a via em duas pistas"
          ligado={e.canteiro > 0}
          aoMudar={(tem) => alterar(e.id, { canteiro: tem ? 2 : 0, medidas: Object.fromEntries(Object.entries(e.medidas).filter(([campo]) => campo !== 'canteiro')) })}
        />
      )}
      <Escolha rotulo={e.canteiro > 0 ? 'Faixas em cada pista' : 'Faixas na pista'} opcoes={FAIXAS} valor={String(Math.min(e.faixas, 4)) as '1'} aoMudar={(n) => alterar(e.id, { faixas: Number(n) })} />
      {e.canteiro === 0 && e.faixas > 1 && (
        <>
          <Interruptor rotulo="Mão única" ligado={e.maoUnica} aoMudar={(maoUnica) => alterar(e.id, { maoUnica })} />
          {!e.maoUnica && (
            <Escolha
              rotulo="Linha do meio"
              opcoes={[['nenhuma', 'Sem'], ['tracejada', 'Tracejada'], ['continua', 'Contínua'], ['dupla', 'Dupla']]}
              valor={e.divisoria}
              aoMudar={(divisoria) => alterar(e.id, { divisoria })}
            />
          )}
        </>
      )}
      <div className="dupla">
        {e.forma !== 'reta' && e.forma !== 'rotatoria' && (
          <CampoGiro
            rotulo={e.forma === 'curva' ? 'Quanto a via vira' : 'Ângulo entre as vias'}
            valor={e.angulo}
            aoDefinir={(angulo) => alterar(e.id, { angulo: Math.min(165, Math.max(15, angulo)) })}
          />
        )}
        <CampoGiro valor={e.giro} aoDefinir={(giro) => alterar(e.id, { giro: ((giro % 360) + 360) % 360 })} />
      </div>
    </>
  );
}
