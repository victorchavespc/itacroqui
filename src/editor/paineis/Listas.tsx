// Lista de vestígios, camadas e situação da escala.
import { Escolha, Interruptor } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { ir } from '../../comum/rota.ts';
import { lugaresPossiveis, textoDaAmarracao } from '../../dominio/amarracao.ts';
import { divergencias, foraDoLugar, medidaNoDesenho, motivosSemEscala, paredesPorMedir, viasPorMedir } from '../../dominio/medidas.ts';
import { escreverMedida } from '../../dominio/numeros.ts';
import { sentido, voltaFechada } from '../../dominio/paredes.ts';
import { type Camada, CAMADAS, type Croqui, doTipo, type Parede } from '../../dominio/tipos.ts';
import { nomeDaMedida } from '../../dominio/vias.ts';
import { emOrdem, moverNaOrdem, travarNumeracao } from '../../dominio/vestigios.ts';
import { abrirAmarracao, abrirPainel, comecarCalibracao, definirPerspectiva, desenhoComMedida } from '../acoes.ts';
import { gravar, mudar, useEditor } from '../estado.ts';

export function ListaDeVestigios() {
  const croqui = useEditor((s) => s.croqui)!;
  const vestigios = emOrdem(croqui.elementos);
  if (vestigios.length === 0) {
    return (
      <div className="vazio">
        <p>Nenhum vestígio ainda. O primeiro recebe o número 1 e a legenda se monta sozinha.</p>
        <button className="secundario" onClick={() => abrirPainel('vestigio')}>
          <Icone nome="vestigio" /> Colocar vestígio
        </button>
      </div>
    );
  }
  return (
    <>
      <Escolha
        rotulo="Numeração"
        opcoes={[['automatica', 'Automática'], ['travada', 'Travada']]}
        valor={croqui.numeracaoTravada ? 'travada' : 'automatica'}
        aoMudar={(v) => gravar(travarNumeracao(croqui, v === 'travada'))}
      />
      <p className="nota">
        {croqui.numeracaoTravada
          ? 'Nenhum número muda sozinho. Use para bater com as plaquetas das fotografias.'
          : 'Ao apagar ou trocar a ordem, os números se refazem. Trave se já usou plaquetas.'}
      </p>
      <ul className="lista">
        {vestigios.map((v, i) => (
          <li key={v.id}>
            <button className="linha-da-lista" onClick={() => mudar({ selecao: [v.id], painel: 'editar', ferramenta: 'selecionar' })}>
              <b className="numero">{v.numero}</b>
              <span>
                {v.descricao || 'Sem descrição'}
                {v.amarracao && <small>{textoDaAmarracao(croqui.elementos, v)}</small>}
              </span>
            </button>
            <button className="so-icone" aria-label={`Subir ${v.descricao}`} disabled={i === 0} onClick={() => gravar(moverNaOrdem(croqui, v.id, -1))}>
              <Icone nome="cima" tamanho={20} />
            </button>
            <button className="so-icone" aria-label={`Descer ${v.descricao}`} disabled={i === vestigios.length - 1} onClick={() => gravar(moverNaOrdem(croqui, v.id, 1))}>
              <Icone nome="baixo" tamanho={20} />
            </button>
          </li>
        ))}
      </ul>
      <button className="secundario" onClick={() => ir(`/croqui/${croqui.id}/exportar`)}>
        <Icone nome="tabela" /> Tabela para o Word
      </button>
    </>
  );
}

const NOME_DA_CAMADA: Record<Camada, string> = {
  base: 'Via, foto ou planta',
  paredes: 'Paredes, portas e janelas',
  objetos: 'Móveis e objetos',
  desenhos: 'Linhas e formas',
  medidas: 'Medidas, textos e pontos fixos',
  vestigios: 'Vestígios',
};

export function Camadas() {
  const croqui = useEditor((s) => s.croqui)!;
  const encaixe = useEditor((s) => s.encaixe);
  const mudarCamada = (c: Camada, campos: Partial<Croqui['camadas'][Camada]>) =>
    gravar({ ...croqui, camadas: { ...croqui.camadas, [c]: { ...croqui.camadas[c], ...campos } } }, { selecao: [] });
  return (
    <>
      <ul className="lista">
        {[...CAMADAS].reverse().map((c) => {
          const { visivel, travada } = croqui.camadas[c];
          return (
            <li key={c}>
              <span className={visivel ? 'nome-da-camada' : 'nome-da-camada apagada'}>{NOME_DA_CAMADA[c]}</span>
              <button className="so-icone" aria-label={`${visivel ? 'Esconder' : 'Mostrar'} ${NOME_DA_CAMADA[c]}`} onClick={() => mudarCamada(c, { visivel: !visivel })}>
                <Icone nome={visivel ? 'visivel' : 'oculto'} />
              </button>
              <button
                className={travada ? 'so-icone aceso' : 'so-icone'}
                aria-label={`${travada ? 'Destravar' : 'Travar'} ${NOME_DA_CAMADA[c]}`}
                onClick={() => mudarCamada(c, { travada: !travada })}
              >
                <Icone nome={travada ? 'travar' : 'destravar'} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="nota">O que está escondido não sai na imagem nem na legenda. O que está travado não se move.</p>
      <Interruptor rotulo="Encaixe automático" detalhe="Gruda em paredes, cantos e ângulos retos" ligado={encaixe} aoMudar={(v) => mudar({ encaixe: v })} />
    </>
  );
}

/** "Largura" e "comprimento" são os nomes usados na hora de criar o cômodo. */
function oQueFalta(croqui: Croqui, w: Parede): string {
  const d = sentido(w);
  const deitada = Math.abs(d.y) < 0.05;
  if ((!deitada && Math.abs(d.x) > 0.05) || !voltaFechada(doTipo(croqui.elementos, 'parede'), w.id)) return 'Falta a medida de uma parede.';
  return deitada ? 'Falta a largura de um cômodo.' : 'Falta o comprimento de um cômodo.';
}

/** "Largura da pista" no meio da frase. */
const minuscula = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

export function SituacaoDaEscala() {
  const croqui = useEditor((s) => s.croqui)!;
  const motivos = motivosSemEscala(croqui);
  const faltam = paredesPorMedir(croqui);
  const vias = viasPorMedir(croqui);
  const erradas = divergencias(croqui);
  const editar = (id: string) => mudar({ selecao: [id], painel: 'editar', ferramenta: 'selecionar' });

  if (motivos.length === 0) {
    return (
      <>
        <div className="caixa certo">
          <Icone nome="escala" />
          <p>
            <b>Croqui em escala.</b> A barra de escala sai no rodapé da imagem e continua certa se ela for redimensionada no Word.
          </p>
        </div>
        <button className="secundario" onClick={() => gravar({ ...croqui, emEscala: false })}>
          Deixar sem escala
        </button>
      </>
    );
  }
  return (
    <>
      <div className="caixa">
        <Icone nome="escala" />
        <p>
          <b>Croqui sem escala.</b> A imagem sai com o aviso “Croqui ilustrativo, sem escala”. Para ter a barra de escala:
        </p>
      </div>
      <ul className="passos">
        {motivos.includes('imagem') && (
          <li>
            Marque dois pontos da foto ou planta e digite a distância real entre eles.
            <button className="secundario" onClick={comecarCalibracao}>
              Marcar dois pontos
            </button>
          </li>
        )}
        {motivos.includes('perspectiva') && (
          <li>
            Foto em perspectiva não tem escala: o que está longe aparece menor.
            <button className="secundario" onClick={() => definirPerspectiva(false)}>
              Foi tirada bem de cima
            </button>
          </li>
        )}
        {motivos.includes('sem-medida') && !motivos.includes('imagem') && !motivos.includes('perspectiva') && faltam.length === 0 && vias.length === 0 && (
          <li>Digite ao menos uma medida feita no local.</li>
        )}
        {vias.map(({ via, campo }) => (
          <li key={`${via.id}-${campo}`}>
            Falta {campo === 'raio' || campo === 'ilha' ? 'o' : 'a'} {minuscula(nomeDaMedida(via, campo))}.
            <button className="secundario" onClick={() => editar(via.id)}>
              Digitar a medida
            </button>
          </li>
        ))}
        {foraDoLugar(croqui).map((v) => (
          <li key={v.id}>
            {Array.isArray(lugaresPossiveis(croqui.elementos, v.amarracao!)) ? `Falta tocar no lugar certo do vestígio ${v.numero}.` : `As distâncias do vestígio ${v.numero} são impossíveis.`}
            <button className="secundario" onClick={() => abrirAmarracao(v.id)}>
              Ver a amarração
            </button>
          </li>
        ))}
        {faltam.map((w) => (
          <li key={w.id}>
            {oQueFalta(croqui, w)}
            <button className="secundario" onClick={() => editar(w.id)}>
              Digitar a medida
            </button>
          </li>
        ))}
        {erradas.map(({ elemento, digitada }) => {
          const ajustado = desenhoComMedida(croqui, elemento);
          const casas = elemento.medida.tipo === 'calculada' ? 2 : elemento.medida.casas;
          return (
            <li key={elemento.id}>
              Foi digitado {escreverMedida(digitada, casas)}, mas no desenho está com {escreverMedida(medidaNoDesenho(elemento))}.
              {ajustado && (
                <button className="secundario" onClick={() => gravar(ajustado)}>
                  Ajustar o desenho
                </button>
              )}
              <button className="secundario" onClick={() => editar(elemento.id)}>
                Rever a medida
              </button>
            </li>
          );
        })}
        {motivos.length === 1 && motivos[0] === 'nao-declarada' && (
          <li>
            As medidas digitadas batem com o desenho. Confirme que o resto foi desenhado seguindo as medidas do local.
            <button className="principal" onClick={() => gravar({ ...croqui, emEscala: true })}>
              Pôr em escala
            </button>
          </li>
        )}
      </ul>
    </>
  );
}
