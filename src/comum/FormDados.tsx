// Dados do caso, que vão para o alto da folha em PDF. Não saem do aparelho, a não ser no arquivo que o Perito enviar.
import type { CampoDosDados, Dados } from '../dominio/tipos.ts';
import { Campo } from './campos.tsx';
import { NOME_DOS_DADOS } from '../dominio/dados.ts';

const EXEMPLO: Record<CampoDosDados, string> = {
  referencia: 'laudo, guia ou ocorrência',
  data: 'dia e hora do exame',
  local: 'rua, número, ponto de referência',
  municipio: 'cidade e estado',
  tempo: 'bom, chuva, neblina',
  luz: 'dia, noite, com iluminação',
  perito: 'nome e matrícula',
};

export function FormDados({ dados, aoMudar }: { dados: Dados; aoMudar: (dados: Dados) => void }) {
  return (
    <div className="formulario">
      {(Object.keys(NOME_DOS_DADOS) as CampoDosDados[]).map((campo) => (
        <Campo key={campo} rotulo={NOME_DOS_DADOS[campo]} exemplo={EXEMPLO[campo]} gravado={dados[campo]} maximo={160} aoConfirmar={(texto) => aoMudar({ ...dados, [campo]: texto.trim() })} />
      ))}
    </div>
  );
}
