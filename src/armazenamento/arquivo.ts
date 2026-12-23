// Arquivo .croqui: um zip com croqui.json e a pasta imagens/. O backup de vários croquis usa uma pasta para
// cada um dentro do mesmo arquivo.
import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate';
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
/** Um .croqui de verdade não chega perto disso; protege contra arquivo feito para travar o aparelho. */
const MAIOR_CONTEUDO = 150 * 1024 * 1024;

const compactar = (arvore: Zippable): Promise<Uint8Array> =>
  new Promise((pronto, falhou) => zip(arvore, { level: 6 }, (erro, dados) => (erro ? falhou(erro) : pronto(dados))));

export async function criarArquivo(itens: readonly CroquiComFotos[]): Promise<Blob> {
  const arvore: Zippable = {};
  for (const [i, { croqui, fotos }] of itens.entries()) {
    const pasta = itens.length === 1 ? '' : `${String(i + 1).padStart(3, '0')}/`;
    arvore[`${pasta}croqui.json`] = strToU8(JSON.stringify(croqui, null, 1));
    for (const f of fotos) {
      const { largura, altura } = f;
      arvore[`${pasta}imagens/${f.id}.${EXTENSAO[f.tipo] ?? 'jpg'}`] = [new Uint8Array(f.bytes), { level: 0, comment: `${largura}x${altura}` }];
    }
  }
  const bytes = await compactar(arvore);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

function abrirZip(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  let total = 0;
  return new Promise((pronto, falhou) =>
    unzip(
      bytes,
      {
        filter: (f) => {
          total += f.originalSize;
          if (total > MAIOR_CONTEUDO) return false;
          return /(^|\/)(croqui\.json|imagens\/[\w-]+\.(jpg|png))$/.test(f.name);
        },
      },
      (erro, dados) => (erro ? falhou(new ArquivoInvalido('Este não é um arquivo .croqui.')) : pronto(dados)),
    ),
  );
}

/** Leva um croqui gravado por uma versão anterior até o formato atual. */
export function migrar(dados: unknown): unknown {
  const versao = typeof dados === 'object' && dados !== null && 'versao' in dados ? Number(dados.versao) : NaN;
  if (!Number.isInteger(versao) || versao < 1) throw new ArquivoInvalido('Este arquivo .croqui está danificado.');
  if (versao > VERSAO_DO_FORMATO) throw new ArquivoInvalido('Este arquivo foi feito numa versão mais nova do site. Feche e abra o itacroqui para atualizar.');
  return dados;
}

export async function lerArquivo(arquivo: Blob): Promise<CroquiComFotos[]> {
  const conteudo = await abrirZip(new Uint8Array(await arquivo.arrayBuffer()));
  const itens: CroquiComFotos[] = [];
  for (const nome of Object.keys(conteudo).filter((n) => n.endsWith('croqui.json')).sort()) {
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
    itens.push({ croqui: lido.data, fotos });
  }
  if (itens.length === 0) throw new ArquivoInvalido('Este não é um arquivo .croqui.');
  return itens;
}

/** Croqui recebido entra como novo quando já existe outro com a mesma identificação: nada é substituído. */
export function semConflito(item: CroquiComFotos, existentes: ReadonlySet<string>): CroquiComFotos {
  return existentes.has(item.croqui.id) ? { ...item, croqui: { ...item.croqui, id: novoId() } } : item;
}
