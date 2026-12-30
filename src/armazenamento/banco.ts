// Banco do próprio navegador (IndexedDB). Nada daqui sai do aparelho.
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { Croqui, TipoDeCroqui } from '../dominio/tipos.ts';

/** O que a lista inicial mostra, sem precisar abrir cada croqui. */
export interface Resumo {
  id: string;
  titulo: string;
  tipo: TipoDeCroqui;
  alteradoEm: string;
  miniatura: string | null;
  /** Data do último arquivo .croqui salvo. */
  backupEm: string | null;
  /** Título e dados do caso, para a busca. Falta nos croquis guardados antes dela. */
  busca?: string;
}

export interface FotoGuardada {
  id: string;
  /** Bytes, e não Blob: o Safari já perdeu Blobs guardados no banco. */
  bytes: ArrayBuffer;
  tipo: string;
  largura: number;
  altura: number;
}

interface Esquema extends DBSchema {
  croquis: { key: string; value: Croqui };
  resumos: { key: string; value: Resumo };
  fotos: { key: string; value: FotoGuardada };
}

let aberto: Promise<IDBPDatabase<Esquema>> | null = null;

export function banco(): Promise<IDBPDatabase<Esquema>> {
  aberto ??= openDB<Esquema>('itacroqui', 1, {
    upgrade(db) {
      db.createObjectStore('croquis', { keyPath: 'id' });
      db.createObjectStore('resumos', { keyPath: 'id' });
      db.createObjectStore('fotos', { keyPath: 'id' });
    },
    terminated() {
      aberto = null;
    },
  }).catch((erro: unknown) => {
    aberto = null;
    throw erro;
  });
  return aberto;
}
