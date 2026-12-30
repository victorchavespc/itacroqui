// Quadriculado de apoio e giro do desenho inteiro.
import { CampoTamanho, Interruptor } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { ladoDaGrade } from '../../dominio/grade.ts';
import { temEscala } from '../../dominio/medidas.ts';
import { girarTudo, mudarGrade } from '../acoes.ts';
import { useEditor } from '../estado.ts';

export function PainelDaGrade() {
  const croqui = useEditor((s) => s.croqui)!;
  const { mostrar, grudar, lado } = croqui.grade;
  return (
    <div className="formulario">
      <Interruptor rotulo="Mostrar o quadriculado" ligado={mostrar} aoMudar={(v) => mudarGrade({ mostrar: v })} />
      <Interruptor rotulo="Grudar nas linhas" detalhe="O que você arrasta para nos cruzamentos" ligado={grudar} aoMudar={(v) => mudarGrade({ grudar: v, ...(v ? { mostrar: true } : {}) })} />
      <CampoTamanho
        rotulo="Um quadrado vale"
        valor={ladoDaGrade(croqui)}
        aoDefinir={(v) => {
          if (v < 0.05 || v > 1000) return 'Digite de 0,05 a 1000.';
          mudarGrade({ lado: v });
          return null;
        }}
      />
      {lado !== null && (
        <button className="discreto" onClick={() => mudarGrade({ lado: null })}>
          Escolher o tamanho sozinho
        </button>
      )}
      <p className="nota">{temEscala(croqui) ? 'Para o quadriculado sair na imagem, ligue em Exportar.' : 'O croqui está sem escala: o tamanho do quadrado serve só para desenhar.'}</p>
    </div>
  );
}

export function PainelDeGirar() {
  return (
    <div className="formulario">
      {[15, 90].map((g) => (
        <div className="dupla" key={g}>
          <button className="secundario" aria-label={`Girar ${g} graus para a esquerda`} onClick={() => girarTudo(-g)}>
            <span className="espelhado">
              <Icone nome="girar" />
            </span>
            {g}°
          </button>
          <button className="secundario" aria-label={`Girar ${g} graus para a direita`} onClick={() => girarTudo(g)}>
            <Icone nome="girar" /> {g}°
          </button>
        </div>
      ))}
      <p className="nota">Gira tudo junto, inclusive a seta de norte. Nenhuma medida muda.</p>
    </div>
  );
}
