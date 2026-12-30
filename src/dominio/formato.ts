// Croqui salvo numa fase abre nas seguintes: aqui ele é trazido para o formato atual.
import { VERSAO_DO_FORMATO } from './tipos.ts';

export class ArquivoInvalido extends Error {}

/**
 * Leva um croqui gravado por uma versão anterior até o formato atual. Até aqui só entraram campos novos, que o esquema
 * completa com o valor de antes.
 */
export function migrar(dados: unknown): unknown {
  const versao = typeof dados === 'object' && dados !== null && 'versao' in dados ? Number(dados.versao) : NaN;
  if (!Number.isInteger(versao) || versao < 1) throw new ArquivoInvalido('Este arquivo .croqui está danificado.');
  if (versao > VERSAO_DO_FORMATO) throw new ArquivoInvalido('Este arquivo foi feito numa versão mais nova do site. Feche e abra o itacroqui para atualizar.');
  return { ...(dados as object), versao: VERSAO_DO_FORMATO };
}
