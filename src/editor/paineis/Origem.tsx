// De onde vieram medidas digitadas em conjunto: as de uma via ou as duas de uma amarração.
import { Campo, Escolha } from '../../comum/campos.tsx';
import { FONTE_PENDENTE } from '../../dominio/medidas.ts';

export function Origem({
  origem,
  fonte,
  aoMudar,
}: {
  origem: 'aferida' | 'informada';
  fonte: string;
  aoMudar: (origem: 'aferida' | 'informada', fonte: string) => void;
}) {
  return (
    <>
      <Escolha
        rotulo="De onde vêm as medidas"
        opcoes={[['aferida', 'Medi no local'], ['informada', 'Informadas']]}
        valor={origem}
        aoMudar={(nova) => aoMudar(nova, fonte || FONTE_PENDENTE)}
      />
      {origem === 'informada' && (
        <Campo
          rotulo="Quem informou"
          gravado={fonte === FONTE_PENDENTE ? '' : fonte}
          exemplo="ex.: projeto da prefeitura"
          maximo={120}
          aoConfirmar={(texto) => {
            if (!texto.trim()) return 'Escreva a fonte. Ela sai na nota do croqui.';
            aoMudar('informada', texto.trim());
            return null;
          }}
        />
      )}
    </>
  );
}
