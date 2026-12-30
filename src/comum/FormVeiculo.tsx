// Escolha do veículo, das vistas e das medidas totais dele.
import { type ReactNode, useDeferredValue, useMemo, useState } from 'react';
import { acharSimbolo, veiculos } from '../biblioteca/biblioteca.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { ajustarAoDesenho, criarCroqui, inserir } from '../dominio/croqui.ts';
import { lerMedida } from '../dominio/numeros.ts';
import type { Croqui } from '../dominio/tipos.ts';
import { medidasDasVistas, type MedidaDoVeiculo, type MedidasDoVeiculo, montarVeiculo, NOME_DA_VISTA, type Veiculo, type Vista, VISTAS } from '../dominio/veiculos.ts';
import { CampoDeMedidaNova } from './campos.tsx';
import { FolhaPronta } from './FolhaPronta.tsx';

export function croquiDoVeiculo(veiculo: Veiculo, vistas: readonly Vista[], medidas: MedidasDoVeiculo, titulo: string): Croqui {
  const emEscala = medidasDasVistas(vistas).every((m) => medidas[m]);
  return ajustarAoDesenho(inserir({ ...criarCroqui('veiculo', titulo), emEscala }, montarVeiculo(veiculo, vistas, medidas, acharSimbolo)), AMBIENTE);
}

const NOME: Record<MedidaDoVeiculo, string> = { comprimento: 'Comprimento', largura: 'Largura', altura: 'Altura' };
const EXEMPLO: Record<MedidaDoVeiculo, string> = { comprimento: 'ex.: 3,90', largura: 'ex.: 1,80', altura: 'ex.: 1,45' };

export function FormVeiculo({ aoCriar, antes }: { aoCriar: (veiculo: Veiculo, vistas: readonly Vista[], medidas: MedidasDoVeiculo) => void; antes?: ReactNode }) {
  const [escolhido, setEscolhido] = useState(veiculos[0]!);
  const [vistas, setVistas] = useState<readonly Vista[]>(VISTAS);
  const [textos, setTextos] = useState<Partial<Record<MedidaDoVeiculo, string>>>({});
  const [cobrar, setCobrar] = useState(false);

  const campos = medidasDasVistas(vistas);
  const medidas = useMemo((): MedidasDoVeiculo => {
    const lidas = campos.flatMap((campo) => {
      const m = lerMedida(textos[campo] ?? '');
      return m && m.valor >= 0.2 && m.valor <= 40 ? [[campo, { tipo: 'aferida', ...m }] as const] : [];
    });
    return Object.fromEntries(lidas);
  }, [textos, vistas]);
  const adiadas = useDeferredValue(medidas);
  const modelo = useMemo(() => {
    const croqui = croquiDoVeiculo(escolhido, vistas, adiadas, '');
    return { ...croqui, saida: { ...croqui.saida, titulo: false, legenda: false } };
  }, [escolhido, vistas, adiadas]);
  const erro = (campo: MedidaDoVeiculo) => (medidas[campo] ? null : textos[campo]?.trim() ? 'Digite um número, como 3,90.' : cobrar ? 'Falta esta medida.' : null);

  const alternar = (v: Vista) => {
    const novas = VISTAS.filter((x) => (x === v ? !vistas.includes(v) : vistas.includes(x)));
    if (novas.length > 0) setVistas(novas);
  };

  return (
    <>
      <div className="chips" role="group" aria-label="Veículo">
        {veiculos.map((v) => (
          <button key={v.id} aria-pressed={v.id === escolhido.id} onClick={() => setEscolhido(v)}>
            {v.nome}
          </button>
        ))}
        {antes}
      </div>
      <div className="previa larga">
        <FolhaPronta croqui={modelo} descricao={`Vistas de ${escolhido.nome}`} />
      </div>
      <fieldset className="grupo">
        <legend>Vistas</legend>
        <div className="chips miudos">
          {VISTAS.map((v) => (
            <button key={v} aria-pressed={vistas.includes(v)} onClick={() => alternar(v)}>
              {NOME_DA_VISTA[v]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="grupo">
        <legend>Medidas totais, de ponta a ponta</legend>
        <div className="tripla">
          {campos.map((campo) => (
            <CampoDeMedidaNova key={campo} rotulo={NOME[campo]} texto={textos[campo] ?? ''} aoMudar={(t) => setTextos({ ...textos, [campo]: t })} exemplo={EXEMPLO[campo]} erro={erro(campo)} />
          ))}
        </div>
        <p className="nota">A largura conta os retrovisores ou o guidão.</p>
      </fieldset>
      <button className="principal" onClick={() => (campos.every((c) => medidas[c]) ? aoCriar(escolhido, vistas, medidas) : setCobrar(true))}>
        Usar estas medidas
      </button>
      <button className="secundario" onClick={() => aoCriar(escolhido, vistas, {})}>
        Não medi, fazer sem escala
      </button>
    </>
  );
}
