// Digitar uma medida e dizer de onde ela veio. É aqui que aferida, informada e calculada se separam.
import { useState } from 'react';
import { CampoMedida, Campo, Escolha } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { ambienteDe } from '../../desenho/ambiente.ts';
import { casasDaCalculada, confere, medidaNoDesenho, type Medivel, temEscala } from '../../dominio/medidas.ts';
import { escreverMedida, type MedidaLida } from '../../dominio/numeros.ts';
import type { Croqui, Medida } from '../../dominio/tipos.ts';
import { definirMedida, desenhoComMedida } from '../acoes.ts';
import { gravar, useEditor } from '../estado.ts';

/** Vai para a imagem enquanto a fonte não é escrita: a medida nunca fica passando por aferida. */
const FONTE_PENDENTE = 'fonte a indicar';
let ultimaFonte = FONTE_PENDENTE;

export function FormMedida({ croqui, e }: { croqui: Croqui; e: Medivel }) {
  const nova = useEditor((s) => s.ferramenta === 'medida');
  const { medida } = e;
  const comEscala = temEscala(croqui);
  const jaCalculada = medida.tipo === 'calculada' && comEscala && !nova && (e.tipo === 'cota' || e.mostrarMedida);
  const [origem, setOrigem] = useState<Medida['tipo']>(medida.tipo !== 'calculada' || jaCalculada ? medida.tipo : 'aferida');
  const noDesenho = medidaNoDesenho(e);
  const { mm } = ambienteDe(croqui);
  const digitada = medida.tipo === 'calculada' ? null : { valor: medida.valor, casas: medida.casas };

  const comOrigem = (m: MedidaLida, tipo: Medida['tipo'], fonte = medida.tipo === 'informada' ? medida.fonte : ultimaFonte): Medida =>
    tipo === 'informada' ? { tipo, ...m, fonte } : { tipo: 'aferida', ...m };

  const mudarOrigem = (tipo: Medida['tipo']) => {
    setOrigem(tipo);
    if (tipo === 'calculada') definirMedida(e.id, { tipo });
    else if (digitada) definirMedida(e.id, comOrigem(digitada, tipo));
  };

  return (
    <>
      <Escolha
        rotulo="De onde vem a medida"
        valor={origem}
        aoMudar={mudarOrigem}
        opcoes={[
          ['aferida', 'Medi no local'],
          ['informada', 'Informada'],
          ...(comEscala || origem === 'calculada' ? [['calculada', 'Calculada'] as const] : []),
        ]}
      />
      {origem === 'calculada' ? (
        <p className="nota">
          {comEscala && <b className="calculada">≈{escreverMedida(noDesenho, casasDaCalculada(mm))}</b>} Tirada do desenho. Na imagem sai em itálico,
          com ≈, para não ser confundida com medida aferida.
        </p>
      ) : (
        <CampoMedida
          key={`${e.id}-${origem}`}
          rotulo={e.tipo === 'parede' ? 'Medida interna, de canto a canto' : origem === 'aferida' ? 'Medida no local' : 'Medida informada'}
          valor={digitada}
          exemplo="4,20"
          foco={nova && !digitada}
          aoDefinir={(m) => definirMedida(e.id, comOrigem(m, origem))}
          aoLimpar={() => definirMedida(e.id, { tipo: 'calculada' })}
        />
      )}
      {medida.tipo === 'informada' && (
        <Campo
          rotulo="Quem informou"
          gravado={medida.fonte === FONTE_PENDENTE ? '' : medida.fonte}
          exemplo="planta do imóvel, fabricante"
          maximo={120}
          foco={medida.fonte === FONTE_PENDENTE}
          aoConfirmar={(texto) => {
            const fonte = texto.trim();
            if (!fonte) return 'Escreva a fonte. Ela sai na nota do croqui.';
            ultimaFonte = fonte;
            definirMedida(e.id, comOrigem({ valor: medida.valor, casas: medida.casas }, 'informada', fonte));
            return null;
          }}
        />
      )}
      <Diferenca croqui={croqui} e={e} mm={mm} noDesenho={noDesenho} />
    </>
  );
}

const aparecer = (aviso: HTMLElement | null) => aviso?.scrollIntoView({ block: 'nearest' });

/** O número digitado não muda sozinho: quem se ajusta é o desenho, se o Perito quiser. */
function Diferenca({ croqui, e, mm, noDesenho }: { croqui: Croqui; e: Medivel; mm: number; noDesenho: number }) {
  const { medida } = e;
  if (medida.tipo === 'calculada' || !croqui.emEscala || confere(medida.valor, noDesenho, mm)) return null;
  const ajustado = desenhoComMedida(croqui, e);
  return (
    <div className="caixa alerta" role="status" ref={aparecer}>
      <Icone nome="alerta" />
      <div>
        <p>
          <b>Não bate com o desenho</b>, em que esta distância dá {escreverMedida(noDesenho)}. Enquanto não bater, o croqui fica sem barra de escala.
        </p>
        {ajustado ? (
          <button className="secundario" onClick={() => gravar(ajustado)}>
            Ajustar o desenho para {escreverMedida(medida.valor, medida.casas)}
          </button>
        ) : (
          <p>As duas pontas estão presas a paredes. Confira a medida ou corrija a da parede.</p>
        )}
      </div>
    </div>
  );
}
