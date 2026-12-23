// Arquivo .croqui: um zip com croqui.json e a pasta imagens/. O backup de vários croquis usa uma pasta para
// cada um dentro do mesmo arquivo.
// A compactação é a imediata (zipSync). A outra, da mesma biblioteca, usa um "worker" criado na hora, que a política
// de segurança do site barra: com um croqui grande o arquivo nunca ficava pronto.
import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate';
import { novoId } from '../dominio/croqui.ts';
import { type Croqui, esquemaCroqui, VERSAO_DO_FORMATO } from '../dominio/tipos.ts';
import type { FotoGuardada } from './banco.ts';

export interface CroquiComFotos {
  croqui: Croqui;
  fotos: FotoGuardada[];
}

export class ArquivoInvalido extends Error {}

const EXTENSAO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };
const TIPO: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png' };
/** Protege contra arquivo feito para travar o aparelho: pequeno no disco e enorme depois de aberto. */
const MAIOR_CONTEUDO = 500 * 1024 * 1024;

export function criarArquivo(itens: readonly CroquiComFotos[]): Blob {
  const arvore: Zippable = {};
  for (const [i, { croqui, fotos }] of itens.entries()) {
    const pasta = itens.length === 1 ? '' : `${String(i + 1).padStart(3, '0')}/`;
    arvore[`${pasta}croqui.json`] = strToU8(JSON.stringify(croqui, null, 1));
    for (const f of fotos) {
      const { largura, altura } = f;
      arvore[`${pasta}imagens/${f.id}.${EXTENSAO[f.tipo] ?? 'jpg'}`] = [new Uint8Array(f.bytes), { level: 0, comment: `${largura}x${altura}` }];
    }
  }
  return new Blob([zipSync(arvore, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

function abrirZip(bytes: Uint8Array): Record<string, Uint8Array> {
  let total = 0;
  try {
    return unzipSync(bytes, {
      filter: (f) => {
        if (!/(^|\/)(croqui\.json|imagens\/[\w-]+\.(jpg|png))$/.test(f.name)) return false;
        total += f.originalSize;
        if (total > MAIOR_CONTEUDO) throw new ArquivoInvalido('Este arquivo é grande demais para abrir neste aparelho.');
        return true;
      },
    });
  } catch (erro) {
    throw erro instanceof ArquivoInvalido ? erro : new ArquivoInvalido('Este não é um arquivo .croqui.');
  }
}

/** Leva um croqui gravado por uma versão anterior até o formato atual. */
export function migrar(dados: unknown): unknown {
  const versao = typeof dados === 'object' && dados !== null && 'versao' in dados ? Number(dados.versao) : NaN;
  if (!Number.isInteger(versao) || versao < 1) throw new ArquivoInvalido('Este arquivo .croqui está danificado.');
  if (versao > VERSAO_DO_FORMATO) throw new ArquivoInvalido('Este arquivo foi feito numa versão mais nova do site. Feche e abra o itacroqui para atualizar.');
  return dados;
}

function lerUm(conteudo: Record<string, Uint8Array>, nome: string): CroquiComFotos {
  const pasta = nome.slice(0, -'croqui.json'.length);
  let dados: unknown;
  try {
    dados = JSON.parse(strFromU8(conteudo[nome]!));
  } catch {
    throw new ArquivoInvalido('Este arquivo .croqui está danificado.');
  }
  const lido = esquemaCroqui.safeParse(migrar(dados));
  if (!lido.success) {
    console.warn(lido.error.issues);
    throw new ArquivoInvalido('Este arquivo .croqui está danificado.');
  }
  const fotos: FotoGuardada[] = [];
  for (const [caminho, bytes] of Object.entries(conteudo)) {
    const m = caminho.startsWith(`${pasta}imagens/`) && /([\w-]+)\.(jpg|png)$/.exec(caminho);
    if (m) fotos.push({ id: m[1]!, bytes: bytes.slice().buffer, tipo: TIPO[m[2]!]!, largura: 0, altura: 0 });
  }
  return { croqui: lido.data, fotos };
}

/** Um croqui danificado não impede de recuperar os outros do mesmo backup: só entra na conta. */
export async function lerArquivo(arquivo: Blob): Promise<{ itens: CroquiComFotos[]; danificados: number }> {
  const conteudo = abrirZip(new Uint8Array(await arquivo.arrayBuffer()));
  const nomes = Object.keys(conteudo).filter((n) => n.endsWith('croqui.json')).sort();
  const itens: CroquiComFotos[] = [];
  let defeito = new ArquivoInvalido('Este não é um arquivo .croqui.');
  for (const nome of nomes) {
    try {
      itens.push(lerUm(conteudo, nome));
    } catch (erro) {
      if (!(erro instanceof ArquivoInvalido)) throw erro;
      defeito = erro;
    }
  }
  if (itens.length === 0) throw defeito;
  return { itens, danificados: nomes.length - itens.length };
}

/** Croqui recebido entra como novo quando já existe outro com a mesma identificação: nada é substituído. */
export function semConflito(item: CroquiComFotos, existentes: ReadonlySet<string>): CroquiComFotos {
  return existentes.has(item.croqui.id) ? { ...item, croqui: { ...item.croqui, id: novoId() } } : item;
}
