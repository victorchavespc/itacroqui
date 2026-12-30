// Primeira pergunta sobre a foto ou planta enviada: ela serve para medir?
import { Icone } from '../../comum/Icone.tsx';
import { comecarCalibracao, definirPerspectiva } from '../acoes.ts';
import { mudar } from '../estado.ts';

export function Calibrar() {
  return (
    <div className="formulario">
      <p>Para ter escala, marque dois pontos da imagem e digite a distância real entre eles. Só vale para planta ou foto tirada bem de cima.</p>
      <button className="principal" onClick={comecarCalibracao}>
        <Icone nome="calibrar" /> Marcar dois pontos
      </button>
      <button
        className="secundario"
        onClick={() => {
          definirPerspectiva(true);
          mudar({ painel: null });
        }}
      >
        Foto em perspectiva, sem escala
      </button>
      <button className="discreto" onClick={() => mudar({ painel: null })}>
        Agora não
      </button>
    </div>
  );
}
