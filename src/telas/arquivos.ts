// Salvar e abrir arquivos .croqui a partir das telas.
import { avisar } from '../comum/avisos.ts';
import { ArquivoInvalido, criarArquivo, type CroquiComFotos, lerArquivo, semConflito } from '../armazenamento/arquivo.ts';
import { fotosUsadas, guardarFoto, lerCroqui, lerFoto, listarCroquis, marcarBackup, salvarCroqui } from '../armazenamento/croquis.ts';
import { abrirFotos } from '../armazenamento/fotos.ts';
import { miniatura } from '../editor/salvamento.ts';
import { baixar, compartilhar, nomeDeArquivo, podeCompartilhar } from '../exportacao/entrega.ts';

const TIPO = 'application/octet-stream';

async function juntar(id: string): Promise<CroquiComFotos | null> {
  const croqui = await lerCroqui(id);
  if (!croqui) return null;
  const fotos = await Promise.all(fotosUsadas(croqui).map(lerFoto));
  return { croqui, fotos: fotos.filter((f) => f !== undefined) };
}

/** Um arquivo com um ou mais croquis. */
export async function salvarBackup(ids: readonly string[]): Promise<void> {
  const itens = (await Promise.all(ids.map(juntar))).filter((i) => i !== null);
  if (itens.length === 0) return;
  const zip = await criarArquivo(itens);
  // Sem dizer que é zip, para o iPhone não mudar a extensão nem abrir o conteúdo.
  const arquivo = new Blob([zip], { type: TIPO });
  const dia = new Date().toLocaleDateString('sv-SE');
  const nome = itens.length === 1 ? nomeDeArquivo(itens[0]!.croqui.titulo, 'croqui') : `itacroqui backup ${dia}.croqui`;
  if (podeCompartilhar(TIPO, nome) && matchMedia('(pointer: coarse)').matches) {
    if (!(await compartilhar(arquivo, nome))) return;
  } else baixar(arquivo, nome);
  await marcarBackup(itens.map((i) => i.croqui.id));
  avisar({ texto: itens.length === 1 ? 'Arquivo .croqui salvo.' : `Backup de ${itens.length} croquis salvo.` });
}

/** Guarda os croquis do arquivo neste aparelho. Devolve os que entraram. */
export async function abrirArquivo(arquivo: File): Promise<string[]> {
  try {
    const existentes = new Set((await listarCroquis()).map((r) => r.id));
    const novos: string[] = [];
    for (const lido of await lerArquivo(arquivo)) {
      const { croqui, fotos } = semConflito(lido, existentes);
      for (const f of fotos) await guardarFoto(f);
      await abrirFotos(fotos.map((f) => f.id));
      await salvarCroqui(croqui, miniatura(croqui));
      existentes.add(croqui.id);
      novos.push(croqui.id);
    }
    await marcarBackup(novos);
    return novos;
  } catch (erro) {
    if (!(erro instanceof ArquivoInvalido)) console.error(erro);
    avisar({ texto: erro instanceof ArquivoInvalido ? erro.message : 'Não consegui abrir esse arquivo.', erro: true });
    return [];
  }
}
