import { avisar, useAviso } from './avisos.ts';
import { Icone } from './Icone.tsx';

export function AvisoNaTela() {
  const aviso = useAviso((s) => s.aviso);
  return (
    <div className="avisos" role="status" aria-live="polite">
      {aviso && (
        <div className={aviso.erro ? 'aviso com-erro' : 'aviso'}>
          <span>{aviso.texto}</span>
          {aviso.acao && (
            <button
              className="acao"
              onClick={() => {
                const { fazer } = aviso.acao!;
                avisar(null);
                fazer();
              }}
            >
              {aviso.acao.nome}
            </button>
          )}
          <button className="so-icone" aria-label="Fechar aviso" onClick={() => avisar(null)}>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </div>
      )}
    </div>
  );
}
