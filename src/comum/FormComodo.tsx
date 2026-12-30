// Escolha do cômodo pronto e das medidas internas. Usado ao criar um croqui e ao juntar outro cômodo.
import { type ReactNode, useDeferredValue, useMemo, useState } from 'react';
import { acharSimbolo, bases } from '../biblioteca/biblioteca.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { type Base, montarComodo, type MedidasDoComodo } from '../dominio/bases.ts';
import { ajustarAoDesenho, criarCroqui, inserir } from '../dominio/croqui.ts';
import { lerMedida } from '../dominio/numeros.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { CampoDeMedidaNova, Interruptor } from './campos.tsx';
import { FolhaPronta } from './FolhaPronta.tsx';

/** Croqui novo com um cômodo pronto. Só tem escala quando as medidas foram digitadas. */
export function croquiDoComodo(base: Base, medidas: MedidasDoComodo, comMoveis: boolean, titulo: string): Croqui {
  const vazio = { ...criarCroqui('interno', titulo), emEscala: medidas.origem !== null };
  return ajustarAoDesenho(inserir(vazio, montarComodo(base, medidas, { comMoveis, tamanho: acharSimbolo })), AMBIENTE);
}

const MENOR = 0.5;
const MAIOR = 100;

export function FormComodo({
  aoCriar,
  previa = true,
  antes,
  textoDoBotao = 'Usar estas medidas',
}: {
  aoCriar: (base: Base, medidas: MedidasDoComodo, comMoveis: boolean) => void;
  previa?: boolean;
  /** Outras opções ao lado dos cômodos. */
  antes?: ReactNode;
  textoDoBotao?: string;
}) {
  const [escolhida, setEscolhida] = useState(bases[0]!);
  const [largura, setLargura] = useState('');
  const [comprimento, setComprimento] = useState('');
  const [comMoveis, setComMoveis] = useState(false);
  const [cobrar, setCobrar] = useState(false);

  const ler = (texto: string) => {
    const m = lerMedida(texto);
    return m && m.valor >= MENOR && m.valor <= MAIOR ? m : null;
  };
  const [l, c] = [ler(largura), ler(comprimento)];
  const medidas = useMemo((): MedidasDoComodo => {
    if (!l || !c) return { largura: l?.valor ?? escolhida.largura, comprimento: c?.valor ?? escolhida.comprimento, origem: null };
    return { largura: l.valor, comprimento: c.valor, origem: { largura: { tipo: 'aferida', ...l }, comprimento: { tipo: 'aferida', ...c } } };
    // Compara pelo texto: `l` e `c` são objetos novos a cada vez.
  }, [largura, comprimento, escolhida]);
  const adiadas = useDeferredValue(medidas);
  const modelo = useMemo(() => {
    const croqui = croquiDoComodo(escolhida, adiadas, comMoveis, '');
    return { ...croqui, saida: { ...croqui.saida, titulo: false, legenda: false } };
  }, [escolhida, adiadas, comMoveis]);

  const erro = (texto: string, lida: unknown) => (lida ? null : texto.trim() ? 'Digite um número, como 4,20.' : cobrar ? 'Falta esta medida.' : null);
  return (
    <>
      <div className="chips" role="group" aria-label="Cômodo">
        {bases.map((b) => (
          <button key={b.id} aria-pressed={b.id === escolhida.id} onClick={() => setEscolhida(b)}>
            {b.nome}
          </button>
        ))}
        {antes}
      </div>
      {previa && (
        <div className="previa">
          <FolhaPronta croqui={modelo} descricao={`Planta de ${escolhida.nome}`} />
        </div>
      )}
      <fieldset className="grupo">
        <legend>Medidas internas, de parede a parede</legend>
        <div className="dupla">
          <CampoDeMedidaNova rotulo="Largura" texto={largura} aoMudar={setLargura} exemplo="ex.: 4,20" erro={erro(largura, l)} />
          <CampoDeMedidaNova rotulo="Comprimento" texto={comprimento} aoMudar={setComprimento} exemplo="ex.: 3,15" erro={erro(comprimento, c)} />
        </div>
      </fieldset>
      {escolhida.moveis.length > 0 && <Interruptor rotulo="Colocar móveis comuns" detalhe="Depois é só arrastar ou apagar" ligado={comMoveis} aoMudar={setComMoveis} />}
      <button
        className="principal"
        onClick={() => {
          if (l && c) aoCriar(escolhida, medidas, comMoveis);
          else setCobrar(true);
        }}
      >
        {textoDoBotao}
      </button>
      <button className="secundario" onClick={() => aoCriar(escolhida, { largura: escolhida.largura, comprimento: escolhida.comprimento, origem: null }, comMoveis)}>
        Não medi, fazer sem escala
      </button>
    </>
  );
}
