// Escolha da via pronta e das medidas dela. Usado ao criar um croqui e ao juntar uma via a ele.
import { type ReactNode, useDeferredValue, useMemo, useState } from 'react';
import { vias } from '../biblioteca/biblioteca.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { ajustarAoDesenho, criarCroqui, inserir, novoId } from '../dominio/croqui.ts';
import { lerMedida } from '../dominio/numeros.ts';
import type { Croqui, MedidaDaVia } from '../dominio/tipos.ts';
import { type MedidasDigitadas, medidasQueDefinem, montarVia, nomeDaMedida, type ViaPronta } from '../dominio/vias.ts';
import { CampoDeMedidaNova } from './campos.tsx';
import { FolhaPronta } from './FolhaPronta.tsx';

/** Croqui novo com uma via pronta. Só tem escala quando as medidas foram digitadas. */
export function croquiDaVia(base: ViaPronta, medidas: MedidasDigitadas, titulo: string): Croqui {
  const vazio = { ...criarCroqui('via', titulo), emEscala: Object.keys(medidas).length > 0 };
  return ajustarAoDesenho(inserir(vazio, [montarVia(base, medidas, novoId())]), AMBIENTE);
}

const MENOR = 0.3;
const MAIOR = 1000;
const EXEMPLO: Record<MedidaDaVia, string> = {
  largura: 'ex.: 7,20',
  transversal: 'ex.: 6,50',
  canteiro: 'ex.: 2,00',
  raio: 'ex.: 35,00',
  ilha: 'ex.: 12,00',
  anel: 'ex.: 7,00',
  margem: 'se mediu',
};

export function FormVia({
  aoCriar,
  previa = true,
  antes,
  textoDoBotao = 'Usar estas medidas',
}: {
  aoCriar: (base: ViaPronta, medidas: MedidasDigitadas) => void;
  previa?: boolean;
  antes?: ReactNode;
  textoDoBotao?: string;
}) {
  const [escolhida, setEscolhida] = useState(vias[0]!);
  const [textos, setTextos] = useState<Partial<Record<MedidaDaVia, string>>>({});
  const [cobrar, setCobrar] = useState(false);

  const campos = medidasQueDefinem(escolhida);
  const medidas = useMemo((): MedidasDigitadas => {
    const lidas = campos.flatMap((campo) => {
      const m = lerMedida(textos[campo] ?? '');
      return m && m.valor >= MENOR && m.valor <= MAIOR ? [[campo, { tipo: 'aferida', ...m }] as const] : [];
    });
    return Object.fromEntries(lidas);
  }, [textos, escolhida]);
  const adiadas = useDeferredValue(medidas);
  const modelo = useMemo(() => {
    // Na prévia a calçada aparece até o fim: ela só sai do desenho se ficar sem medida ao lado de medidas reais.
    const croqui = croquiDaVia(escolhida, adiadas, '');
    return { ...croqui, saida: { ...croqui.saida, titulo: false, legenda: false } };
  }, [escolhida, adiadas]);

  // Calçada e acostamento podem ficar sem medida: aí não são desenhados.
  const falta = (campo: MedidaDaVia) => !medidas[campo] && campo !== 'margem';
  const erro = (campo: MedidaDaVia) => {
    if (medidas[campo]) return null;
    if (textos[campo]?.trim()) return 'Digite um número, como 7,20.';
    return cobrar && falta(campo) ? 'Falta esta medida.' : null;
  };
  const beira = escolhida.beira === 'acostamento' ? 'o acostamento' : 'a calçada';

  return (
    <>
      <div className="chips" role="group" aria-label="Via">
        {vias.map((v) => (
          <button key={v.id} aria-pressed={v.id === escolhida.id} onClick={() => setEscolhida(v)}>
            {v.nome}
          </button>
        ))}
        {antes}
      </div>
      {previa && (
        <div className="previa">
          <FolhaPronta croqui={modelo} descricao={`Desenho de ${escolhida.nome}`} />
        </div>
      )}
      <fieldset className="grupo">
        <legend>Medidas feitas no local</legend>
        <div className="dupla">
          {campos.map((campo) => (
            <CampoDeMedidaNova
              key={campo}
              rotulo={nomeDaMedida(escolhida, campo)}
              texto={textos[campo] ?? ''}
              aoMudar={(t) => setTextos({ ...textos, [campo]: t })}
              exemplo={EXEMPLO[campo]}
              erro={erro(campo)}
            />
          ))}
        </div>
        {campos.includes('margem') && <p className="nota">Sem a medida, {beira} não entra no desenho.</p>}
      </fieldset>
      <button className="principal" onClick={() => (campos.some(falta) || campos.some((c) => erro(c)) ? setCobrar(true) : aoCriar(escolhida, medidas))}>
        {textoDoBotao}
      </button>
      <button className="secundario" onClick={() => aoCriar(escolhida, {})}>
        Não medi, fazer sem escala
      </button>
    </>
  );
}
