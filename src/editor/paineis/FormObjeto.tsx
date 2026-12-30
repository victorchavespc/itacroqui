// Partes do formulário de um objeto: posição, cor, etiqueta e o que está escrito nele.
import { acharSimbolo, miniaturaDoSimbolo, posicoesDe } from '../../biblioteca/biblioteca.ts';
import { Campo, CampoTexto, Escolha, Interruptor } from '../../comum/campos.tsx';
import { COR_DO_OBJETO } from '../../desenho/cores.ts';
import { ambienteDe } from '../../desenho/ambiente.ts';
import { descreverObjeto, etiquetaAoLado, NOME_DA_COR } from '../../dominio/etiquetas.ts';
import { CORES_DE_OBJETO, type Croqui, doTipo, type SimboloNoCroqui, type Vestigio } from '../../dominio/tipos.ts';
import { alterar, escreverNoSimbolo, etiquetar, mudarPosicao, pintar } from '../acoes.ts';

/** Tombado, com ocupante, com a luz acesa: só o que o Perito escolher. */
export function ComoEsta({ e }: { e: SimboloNoCroqui | Vestigio }) {
  const s = e.simbolo === null ? undefined : acharSimbolo(e.simbolo);
  const posicoes = s ? posicoesDe(s) : [];
  if (posicoes.length < 2) return null;
  return (
    <div className="campo">
      <span className="rotulo">Como está</span>
      <div className="posicoes" role="group" aria-label="Como está">
        {posicoes.map((p) => (
          <button key={p.id} className="cartao" aria-pressed={p.id === s!.id} onClick={() => mudarPosicao(e.id, p)}>
            <img src={miniaturaDoSimbolo(p)} alt="" />
            {p.variante ?? p.nome}
          </button>
        ))}
      </div>
    </div>
  );
}

const maiuscula = (texto: string): string => texto[0]!.toUpperCase() + texto.slice(1);

export function CorDoObjeto({ e }: { e: SimboloNoCroqui | Vestigio }) {
  if (e.simbolo === null || !acharSimbolo(e.simbolo)?.pintavel) return null;
  return (
    <div className="campo">
      <span className="rotulo">Cor{e.cor ? `: ${NOME_DA_COR[e.cor]}` : ''}</span>
      <div className="amostras" role="group" aria-label="Cor">
        <button aria-label="Sem cor" title="Sem cor" aria-pressed={!e.cor} className="sem-cor" onClick={() => pintar(e.id, undefined)} />
        {CORES_DE_OBJETO.map((cor) => (
          <button
            key={cor}
            aria-label={maiuscula(NOME_DA_COR[cor])}
            title={maiuscula(NOME_DA_COR[cor])}
            aria-pressed={e.cor === cor}
            style={{ background: COR_DO_OBJETO[cor] }}
            onClick={() => pintar(e.id, cor)}
          />
        ))}
      </div>
    </div>
  );
}

export function EscritoNoObjeto({ e }: { e: SimboloNoCroqui | Vestigio }) {
  const escrito = e.simbolo === null ? undefined : acharSimbolo(e.simbolo)?.escrito;
  if (!escrito) return null;
  return <Campo rotulo={escrito.rotulo} teclado="numeric" exemplo={escrito.exemplo} gravado={e.escrito ?? ''} maximo={6} aoConfirmar={(texto) => escreverNoSimbolo(e.id, texto.trim())} />;
}

export function EtiquetaDoObjeto({ croqui, e }: { croqui: Croqui; e: SimboloNoCroqui }) {
  const s = acharSimbolo(e.simbolo);
  const { etiqueta } = e;
  const mudar = (campos: Partial<NonNullable<typeof etiqueta>>) => alterar(e.id, { etiqueta: { ...etiqueta!, ...campos } });
  const noMeio = etiqueta && !etiqueta.dx && !etiqueta.dy;
  return (
    <>
      <Interruptor rotulo="Etiqueta e nome na legenda" detalhe={etiqueta ? undefined : `Para identificar no desenho, como ${s?.etiqueta ?? 'P'}1`} ligado={!!etiqueta} aoMudar={(ligar) => etiquetar(e.id, ligar)} />
      {etiqueta && (
        <>
          <div className="dupla">
            <Campo
              rotulo="Etiqueta"
              gravado={etiqueta.texto}
              maximo={5}
              aoConfirmar={(texto) => {
                const novo = texto.trim().toUpperCase();
                if (!novo) return 'Digite a etiqueta.';
                if (doTipo(croqui.elementos, 'simbolo').some((x) => x.id !== e.id && x.etiqueta?.texto.toUpperCase() === novo)) return `Já existe ${novo}.`;
                mudar({ texto: novo });
                return null;
              }}
            />
            <Escolha
              rotulo="Lugar"
              opcoes={[['meio', 'No meio'], ['lado', 'Ao lado']]}
              valor={noMeio ? 'meio' : 'lado'}
              aoMudar={(v) => mudar(v === 'meio' ? { dx: 0, dy: 0 } : etiquetaAoLado(e, etiqueta.texto, ambienteDe(croqui)))}
            />
          </div>
          <CampoTexto
            rotulo="Descrição na legenda"
            valor={etiqueta.descricao || descreverObjeto(s, e.cor)}
            maximo={200}
            semQuebra
            // Igual à automática, continua automática: acompanha a cor e a posição.
            aoMudar={(texto) => mudar({ descricao: texto.trim() === descreverObjeto(s, e.cor) ? '' : texto.trim() })}
          />
        </>
      )}
    </>
  );
}
