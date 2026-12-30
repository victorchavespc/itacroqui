// Guardar, abrir, listar e apagar croquis.
import { novoId } from '../dominio/croqui.ts';
import { textoDaBusca } from '../dominio/dados.ts';
import { migrar } from '../dominio/formato.ts';
import { type Croqui, doTipo, esquemaCroqui, MAIOR_TITULO } from '../dominio/tipos.ts';
import { banco, type FotoGuardada, type Resumo } from './banco.ts';

export const fotosUsadas = (croqui: Croqui): string[] => [...new Set(doTipo(croqui.elementos, 'imagem').map((e) => e.imagem))];

export async function salvarCroqui(croqui: Croqui, miniatura: string | null): Promise<void> {
  const db = await banco();
  const tx = db.transaction(['croquis', 'resumos'], 'readwrite');
  const anterior = await tx.objectStore('resumos').get(croqui.id);
  await Promise.all([
    tx.objectStore('croquis').put(croqui),
    tx.objectStore('resumos').put({
      id: croqui.id,
      titulo: croqui.titulo,
      tipo: croqui.tipo,
      alteradoEm: croqui.alteradoEm,
      miniatura: miniatura ?? anterior?.miniatura ?? null,
      backupEm: anterior?.backupEm ?? null,
      busca: textoDaBusca(croqui.titulo, croqui.dados),
    }),
    tx.done,
  ]);
}

/** O croqui guardado por uma versão anterior do site chega completo, com os campos que não existiam nela. */
export async function lerCroqui(id: string): Promise<Croqui | undefined> {
  const guardado = await (await banco()).get('croquis', id);
  if (!guardado) return undefined;
  const lido = esquemaCroqui.safeParse(migrar(guardado));
  if (!lido.success) console.warn('Croqui guardado fora do formato', lido.error.issues);
  return lido.data ?? guardado;
}

/** Do mais recente para o mais antigo. */
export async function listarCroquis(): Promise<Resumo[]> {
  const lista = await (await banco()).getAll('resumos');
  return lista.sort((a, b) => b.alteradoEm.localeCompare(a.alteradoEm));
}

export const semBackup = (r: Resumo): boolean => r.backupEm === null || r.backupEm < r.alteradoEm;

export async function marcarBackup(ids: readonly string[]): Promise<void> {
  const db = await banco();
  const tx = db.transaction('resumos', 'readwrite');
  const agora = new Date().toISOString();
  for (const id of ids) {
    const r = await tx.store.get(id);
    if (r) await tx.store.put({ ...r, backupEm: agora });
  }
  await tx.done;
}

export async function apagarCroqui(id: string): Promise<void> {
  const db = await banco();
  const tx = db.transaction(['croquis', 'resumos', 'fotos'], 'readwrite');
  const croqui = await tx.objectStore('croquis').get(id);
  await tx.objectStore('croquis').delete(id);
  await tx.objectStore('resumos').delete(id);
  // A foto só é apagada se nenhum outro croqui a usa (cópias compartilham a mesma).
  if (croqui) {
    const orfas = new Set(fotosUsadas(croqui));
    for (const outro of orfas.size > 0 ? await tx.objectStore('croquis').getAll() : []) fotosUsadas(outro).forEach((f) => orfas.delete(f));
    for (const f of orfas) await tx.objectStore('fotos').delete(f);
  }
  await tx.done;
}

/** "Croqui 01: Quarto" vira "Croqui 02: Quarto", com o primeiro número livre. */
export function proximoTitulo(titulo: string, existentes: readonly string[]): string {
  const numero = (t: string) => Number(/^\s*croqui\s*0*(\d+)/i.exec(t)?.[1] ?? 0);
  const proximo = String(Math.max(0, ...existentes.map(numero)) + 1).padStart(2, '0');
  const novo = /^\s*croqui\s*\d+/i.test(titulo) ? titulo.replace(/^\s*croqui\s*\d+/i, `Croqui ${proximo}`) : `Croqui ${proximo}: ${titulo}`;
  return novo.slice(0, MAIOR_TITULO);
}

export async function duplicarCroqui(id: string): Promise<string | null> {
  const croqui = await lerCroqui(id);
  if (!croqui) return null;
  const lista = await listarCroquis();
  const agora = new Date().toISOString();
  const copia: Croqui = { ...croqui, id: novoId(), titulo: proximoTitulo(croqui.titulo, lista.map((r) => r.titulo)), criadoEm: agora, alteradoEm: agora };
  await salvarCroqui(copia, lista.find((r) => r.id === id)?.miniatura ?? null);
  return copia.id;
}

/** A foto que já está guardada nunca é substituída: outro croqui pode estar usando. */
export async function guardarFoto(foto: FotoGuardada): Promise<void> {
  const db = await banco();
  const tx = db.transaction('fotos', 'readwrite');
  if ((await tx.store.getKey(foto.id)) === undefined) await tx.store.put(foto);
  await tx.done;
}
export const lerFoto = async (id: string): Promise<FotoGuardada | undefined> => (await banco()).get('fotos', id);

/** Pede ao navegador para não apagar os croquis por falta de espaço. Nem todos atendem. */
export async function pedirPermanencia(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Sem esse recurso o aviso de backup continua valendo.
  }
}
