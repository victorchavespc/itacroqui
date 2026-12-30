// Campos usados nos formulários. Tamanho de toque confortável e letra de 16 px, para o iPhone não aproximar
// a tela quando o campo recebe o foco.
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { escreverCurto, escreverNumero, lerGraus, lerMedida, type MedidaLida } from '../dominio/numeros.ts';
import { MAIOR_TITULO } from '../dominio/tipos.ts';

/**
 * O corretor do teclado trocaria "arvore" por outra palavra, e nome, número e placa por algo que ninguém digitou. No
 * iPhone, o balão dele ainda engole o toque seguinte. Fica ligado só nos textos corridos (CampoTexto).
 */
export const SEM_CORRETOR = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false } as const;

interface PropsDoCampo {
  rotulo: string;
  /** Texto que representa o valor gravado. */
  gravado: string;
  aoConfirmar: (texto: string) => string | null | void;
  unidade?: string;
  teclado?: 'decimal' | 'numeric' | 'text';
  exemplo?: string;
  foco?: boolean;
  maximo?: number;
}

/**
 * Campo de uma linha que só grava ao confirmar (Enter, ou ao sair dele). `aoConfirmar` devolve uma mensagem
 * quando o texto não serve.
 */
export function Campo({ rotulo, gravado, aoConfirmar, unidade, teclado = 'text', exemplo, foco = false, maximo }: PropsDoCampo) {
  const [texto, setTexto] = useState(gravado);
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const editando = useRef(false);
  const id = useId();
  const ultimo = useRef({ texto, gravado, aoConfirmar });
  ultimo.current = { texto, gravado, aoConfirmar };

  useEffect(() => {
    if (!editando.current) setTexto(gravado);
  }, [gravado]);

  useEffect(() => {
    if (foco) campo.current?.focus({ preventScroll: true });
  }, [foco]);

  const confirmar = () => {
    if (texto.trim() === gravado.trim()) {
      setErro(null);
      return;
    }
    setErro(aoConfirmar(texto) || null);
  };
  // Se a pessoa sai da tela sem confirmar, o que foi digitado vale do mesmo jeito.
  useLayoutEffect(
    () => () => {
      const u = ultimo.current;
      if (editando.current && u.texto.trim() !== u.gravado.trim()) u.aoConfirmar(u.texto);
    },
    [],
  );

  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className={erro ? 'entrada com-erro' : 'entrada'}>
        <input
          id={id}
          ref={campo}
          type="text"
          inputMode={teclado}
          enterKeyHint="done"
          {...SEM_CORRETOR}
          placeholder={exemplo}
          maxLength={maximo}
          value={texto}
          aria-invalid={erro !== null}
          aria-describedby={erro ? `${id}-erro` : undefined}
          onChange={(e) => {
            editando.current = true;
            setTexto(e.target.value);
          }}
          onFocus={(e) => {
            editando.current = true;
            if (teclado !== 'text') e.target.select();
          }}
          onBlur={() => {
            editando.current = false;
            confirmar();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setTexto(gravado);
              setErro(null);
              e.stopPropagation();
            }
          }}
        />
        {unidade && <span aria-hidden="true">{unidade}</span>}
      </div>
      {erro && (
        <p className="erro-do-campo" id={`${id}-erro`} role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

const ERRO_DE_MEDIDA = 'Digite um número, como 4,20.';

/** Medida em metros. Aceita vírgula ou ponto, e também "85cm". */
export function CampoMedida({
  valor,
  aoDefinir,
  aoLimpar,
  ...resto
}: {
  rotulo: string;
  valor: MedidaLida | null;
  aoDefinir: (m: MedidaLida) => string | null | void;
  aoLimpar?: () => void;
  exemplo?: string;
  foco?: boolean;
}) {
  return (
    <Campo
      {...resto}
      unidade="m"
      teclado="decimal"
      gravado={valor ? escreverNumero(valor.valor, valor.casas) : ''}
      aoConfirmar={(texto) => {
        if (texto.trim() === '') {
          if (!aoLimpar) return ERRO_DE_MEDIDA;
          aoLimpar();
          return null;
        }
        const lida = lerMedida(texto);
        return lida ? aoDefinir(lida) : ERRO_DE_MEDIDA;
      }}
    />
  );
}

/** Tamanho de um desenho, em metros, sem zeros sobrando. */
export function CampoTamanho({ rotulo, valor, aoDefinir }: { rotulo: string; valor: number; aoDefinir: (valor: number) => string | null | void }) {
  return (
    <Campo
      rotulo={rotulo}
      unidade="m"
      teclado="decimal"
      gravado={escreverCurto(valor)}
      aoConfirmar={(texto) => {
        const lida = lerMedida(texto);
        return lida ? aoDefinir(lida.valor) : ERRO_DE_MEDIDA;
      }}
    />
  );
}

export function CampoGiro({ rotulo = 'Giro', valor, aoDefinir }: { rotulo?: string; valor: number; aoDefinir: (graus: number) => void }) {
  return (
    <Campo
      rotulo={rotulo}
      unidade="graus"
      teclado="decimal"
      gravado={escreverCurto(Number(valor.toFixed(1)))}
      aoConfirmar={(texto) => {
        const graus = lerGraus(texto);
        if (graus === null) return 'Digite de 0 a 360.';
        aoDefinir(graus);
        return null;
      }}
    />
  );
}

/** Texto de mais de uma linha. Grava enquanto digita, com uma pausa curta, e ao sair. */
export function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  linhas = 2,
  maximo = MAIOR_TITULO,
  foco = false,
  semQuebra = false,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (texto: string) => void;
  linhas?: number;
  maximo?: number;
  foco?: boolean;
  semQuebra?: boolean;
}) {
  const [texto, setTexto] = useState(valor);
  const editando = useRef(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** O que foi digitado e ainda não foi gravado. */
  const pendente = useRef<string | null>(null);
  const mudar = useRef(aoMudar);
  mudar.current = aoMudar;
  const id = useId();

  useEffect(() => {
    if (!editando.current) setTexto(valor);
  }, [valor]);
  useEffect(() => {
    if (!foco) return;
    campo.current?.focus({ preventScroll: true });
    campo.current?.select();
  }, [foco]);

  const gravar = () => {
    clearTimeout(relogio.current);
    const t = pendente.current;
    pendente.current = null;
    if (t !== null) mudar.current(t);
  };
  // O formulário pode sumir no meio da digitação, quando a pessoa toca em outro objeto ou sai da tela.
  useLayoutEffect(() => () => gravar(), []);

  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <textarea
          id={id}
          ref={campo}
          rows={linhas}
          maxLength={maximo}
          value={texto}
          enterKeyHint={semQuebra ? 'done' : 'enter'}
          onChange={(e) => {
            const t = semQuebra ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value;
            editando.current = true;
            pendente.current = t;
            setTexto(t);
            clearTimeout(relogio.current);
            relogio.current = setTimeout(gravar, 500);
          }}
          onKeyDown={(e) => {
            if (semQuebra && e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onBlur={() => {
            editando.current = false;
            gravar();
          }}
        />
      </div>
    </div>
  );
}

export function Interruptor({ rotulo, detalhe, ligado, aoMudar }: { rotulo: string; detalhe?: string; ligado: boolean; aoMudar: (ligado: boolean) => void }) {
  return (
    <label className="interruptor">
      <span>
        {rotulo}
        {detalhe && <small>{detalhe}</small>}
      </span>
      <input type="checkbox" role="switch" checked={ligado} onChange={(e) => aoMudar(e.target.checked)} />
    </label>
  );
}

/**
 * Campos sob um rótulo. Sem `fieldset`: no Safari do iPhone, quando a prévia de cima muda de tamanho, ele pode abrir
 * um vão da altura do rótulo.
 */
export function Grupo({ rotulo, classe = 'grupo', papel = 'group', children }: { rotulo: string; classe?: string; papel?: 'group' | 'radiogroup'; children: ReactNode }) {
  const id = useId();
  return (
    <div className={classe} role={papel} aria-labelledby={id}>
      <p id={id} className="rotulo">
        {rotulo}
      </p>
      {children}
    </div>
  );
}

/** Uma escolha entre poucas opções, todas à vista. */
export function Escolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
}: {
  rotulo: string;
  opcoes: readonly (readonly [T, ReactNode])[];
  valor: T;
  aoMudar: (valor: T) => void;
}) {
  const nome = useId();
  return (
    <Grupo rotulo={rotulo} classe="escolha" papel="radiogroup">
      <div>
        {opcoes.map(([id, texto]) => (
          <label key={id} className={id === valor ? 'marcada' : undefined}>
            <input type="radio" name={nome} checked={id === valor} onChange={() => aoMudar(id)} />
            {texto}
          </label>
        ))}
      </div>
    </Grupo>
  );
}

/** Uma escolha entre opções de nome comprido, que não caberiam lado a lado. */
export function CampoLista<T extends string>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: readonly (readonly [T, string])[]; valor: T; aoMudar: (valor: T) => void }) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <select id={id} value={valor} onChange={(e) => aoMudar(e.target.value as T)}>
          {opcoes.map(([op, nome]) => (
            <option key={op} value={op}>
              {nome}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** Medida digitada antes de o croqui existir: vale o que está escrito, sem confirmar. */
export function CampoDeMedidaNova({ rotulo, texto, aoMudar, exemplo, erro }: { rotulo: string; texto: string; aoMudar: (texto: string) => void; exemplo: string; erro: string | null }) {
  return (
    <label className="campo">
      {rotulo}
      <span className={erro ? 'entrada com-erro' : 'entrada'}>
        <input
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          {...SEM_CORRETOR}
          placeholder={exemplo}
          value={texto}
          onChange={(e) => aoMudar(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <span aria-hidden="true">m</span>
      </span>
      {erro && <span className="erro-do-campo">{erro}</span>}
    </label>
  );
}
