// Gaveta de símbolos e de vestígios. Tocar coloca no desenho; no computador também dá para arrastar.
import { type DragEvent, useDeferredValue, useState } from 'react';
import { buscarSimbolos, categorias, miniaturaDoSimbolo, naLista, type Simbolo, simbolos } from '../../biblioteca/biblioteca.ts';
import { SEM_CORRETOR } from '../../comum/campos.tsx';
import { Icone } from '../../comum/Icone.tsx';
import { AMARELO, TINTA } from '../../desenho/cores.ts';
import { emOrdem, proximoNumero } from '../../dominio/vestigios.ts';
import { combina } from '../../dominio/dados.ts';
import { NOME_DO_ESTILO } from '../../dominio/linhas.ts';
import { abrirPainel, colocarSimbolo, colocarVestigio, usarFerramenta } from '../acoes.ts';
import { useEditor } from '../estado.ts';

/** Tipo do dado que acompanha o símbolo arrastado com o mouse. */
export const ARRASTADO = 'application/x-itacroqui-simbolo';
export const SO_NUMERO = 'so-numero';

function Cartao({ s }: { s: Simbolo }) {
  const arrastar = (e: DragEvent) => {
    e.dataTransfer.setData(ARRASTADO, s.id);
    e.dataTransfer.effectAllowed = 'copy';
  };
  return (
    <button className="cartao" draggable onDragStart={arrastar} onClick={() => colocarSimbolo(s.id)}>
      <img src={miniaturaDoSimbolo(s)} alt="" loading="lazy" draggable={false} />
      {s.nome}
    </button>
  );
}

const DE_DESENHAR = ['muro', 'cerca', 'defensa', 'pneu', 'sulco'] as const;

/** Vêm primeiro nos croquis de via e de veículo. */
const DE_RUA = new Set(['veiculos', 'sinalizacao', 'animais']);
/** A categoria aberta não pode ficar escondida no fim da fila. */
const aVista = (botao: HTMLElement | null): void => {
  const fila = botao?.parentElement;
  if (!botao || !fila) return;
  const [b, f] = [botao.getBoundingClientRect(), fila.getBoundingClientRect()];
  if (b.right > f.right || b.left < f.left) fila.scrollLeft += b.left - f.left - 16;
};

let ultimaCategoria = categorias[0]?.id ?? '';
/** Categoria que combina com o cômodo escolhido. */
export const comecarNaCategoria = (id: string): void => void (ultimaCategoria = id);

export function Simbolos() {
  const [categoria, setCategoria] = useState(ultimaCategoria);
  const [busca, setBusca] = useState('');
  const tipo = useEditor((s) => s.croqui!.tipo);
  const ordenadas = tipo === 'via' || tipo === 'veiculo' ? [...categorias].sort((a, b) => Number(DE_RUA.has(b.id)) - Number(DE_RUA.has(a.id))) : categorias;
  const termo = useDeferredValue(busca);
  const achados = termo.trim() ? buscarSimbolos(simbolos, termo) : simbolos.filter((s) => s.categoria === categoria && naLista(s));
  // Muro, cerca e marca de pneu são desenhados de um ponto ao outro, e não colocados prontos.
  const linhas = termo.trim() ? DE_DESENHAR.filter((id) => combina(NOME_DO_ESTILO[id], termo.trim())) : [];
  return (
    <div className="simbolos">
      <label className="busca">
        <Icone nome="busca" tamanho={20} />
        <input
          type="search"
          placeholder="Buscar símbolo"
          aria-label="Buscar símbolo"
          enterKeyHint="search"
          {...SEM_CORRETOR}
          autoCapitalize="none"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {!termo.trim() && (
        <div className="chips fila" role="group" aria-label="Categorias">
          {ordenadas.map((c) => (
            <button
              key={c.id}
              ref={c.id === categoria ? aVista : undefined}
              aria-pressed={c.id === categoria}
              onClick={() => {
                ultimaCategoria = c.id;
                setCategoria(c.id);
              }}
            >
              {c.nome}
            </button>
          ))}
        </div>
      )}
      <div className="grade">
        {achados.map((s) => (
          <Cartao key={s.id} s={s} />
        ))}
      </div>
      {linhas.length > 0 && (
        <div className="grade">
          {linhas.map((id) => (
            <button key={id} className="cartao com-icone" onClick={() => usarFerramenta(id)}>
              <Icone nome={id} tamanho={30} />
              {NOME_DO_ESTILO[id]}
            </button>
          ))}
        </div>
      )}
      {achados.length + linhas.length === 0 && <p className="nota">Nada com esse nome. Tente outra palavra ou desenhe com Mais, Desenho.</p>}
    </div>
  );
}

const DE_VESTIGIO = simbolos.filter((s) => s.vestigio);

export function NovoVestigio() {
  const elementos = useEditor((s) => s.croqui!.elementos);
  const quantos = emOrdem(elementos).length;
  return (
    <div className="simbolos">
      <div className="grade">
        <button
          className="cartao"
          draggable
          onDragStart={(e) => e.dataTransfer.setData(ARRASTADO, SO_NUMERO)}
          onClick={() => colocarVestigio(null)}
        >
          <svg viewBox="0 0 60 60" aria-hidden="true">
            <circle cx="30" cy="30" r="17" fill={AMARELO} stroke={TINTA} strokeWidth="2.2" />
            <text x="30" y="37.5" fontSize="21" fontWeight="700" textAnchor="middle" fill={TINTA}>
              {proximoNumero(elementos)}
            </text>
          </svg>
          Só o número
        </button>
        {DE_VESTIGIO.map((s) => (
          <Cartao key={s.id} s={s} />
        ))}
      </div>
      {quantos > 0 && (
        <button className="secundario" onClick={() => abrirPainel('lista')}>
          <Icone nome="lista" /> Lista e numeração
        </button>
      )}
    </div>
  );
}
