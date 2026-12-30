// Salvar e abrir arquivos a partir das telas.
import { avisar } from '../comum/avisos.ts';
import { ehIphone, instalado } from '../comum/tela.ts';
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

/** Entrega pelo menu do aparelho ou baixa. Devolve false se a pessoa desistiu. */
async function entregar(arquivo: Blob, nome: string, peloMenu: boolean): Promise<boolean> {
  if (peloMenu && podeCompartilhar(arquivo.type, nome)) {
    try {
      return await compartilhar(arquivo, nome);
    } catch (erro) {
      // O celular pode recusar o menu quando o arquivo demora a ficar pronto depois do toque. Aí ele é baixado.
      console.warn(erro);
    }
  }
  baixar(arquivo, nome);
  return true;
}

/**
 * Salva uma imagem ou um PDF. No iPhone, o PDF baixado toma o lugar do site e perde o nome, e no site instalado não há
 * botão de voltar: ali o arquivo vai pelo menu do aparelho, que tem "Salvar em Arquivos".
 */
export const salvarArquivo = (arquivo: Blob, nome: string): Promise<boolean> =>
  entregar(arquivo, nome, ehIphone() && (arquivo.type === 'application/pdf' || instalado()));

/** Um arquivo com um ou mais croquis. */
export async function salvarBackup(ids: readonly string[]): Promise<void> {
  const itens = (await Promise.all(ids.map(juntar))).filter((i) => i !== null);
  if (itens.length === 0) return;
  // Sem dizer que é zip, para o iPhone não mudar a extensão nem abrir o conteúdo.
  const arquivo = new Blob([criarArquivo(itens)], { type: TIPO });
  const dia = new Date().toLocaleDateString('sv-SE');
  const nome = itens.length === 1 ? nomeDeArquivo(itens[0]!.croqui.titulo, 'croqui') : `itacroqui backup ${dia}.croqui`;
  if (!(await entregar(arquivo, nome, matchMedia('(pointer: coarse)').matches))) return;
  await marcarBackup(itens.map((i) => i.croqui.id));
  avisar({ texto: itens.length === 1 ? 'Arquivo .croqui salvo.' : `Backup de ${itens.length} croquis salvo.` });
}

/** Guarda os croquis do arquivo neste aparelho. Devolve os que entraram. */
export async function abrirArquivo(arquivo: File): Promise<string[]> {
  try {
    const existentes = new Set((await listarCroquis()).map((r) => r.id));
    const novos: string[] = [];
    const { itens, danificados } = await lerArquivo(arquivo);
    for (const lido of itens) {
      const { croqui, fotos } = semConflito(lido, existentes);
      for (const f of fotos) await guardarFoto(f);
      await abrirFotos(fotos.map((f) => f.id));
      await salvarCroqui(croqui, miniatura(croqui));
      existentes.add(croqui.id);
      novos.push(croqui.id);
    }
    await marcarBackup(novos);
    if (danificados > 0) {
      const texto = danificados === 1 ? 'Um croqui deste arquivo está danificado e não abriu.' : `${danificados} croquis deste arquivo estão danificados e não abriram.`;
      avisar({ texto, erro: true });
    } else if (novos.length > 1) avisar({ texto: `${novos.length} croquis abertos.` });
    return novos;
  } catch (erro) {
    if (!(erro instanceof ArquivoInvalido)) console.error(erro);
    avisar({ texto: erro instanceof ArquivoInvalido ? erro.message : 'Não consegui abrir esse arquivo.', erro: true });
    return [];
  }
}
