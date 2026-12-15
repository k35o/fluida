import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';

import { decodeArtwork, encodeArtwork } from '../engine/artwork';
import type { Artwork } from '../engine/artwork';
import { SHAPES } from '../engine/shape';
import type { Shape } from '../engine/shape';

/** ギャラリーに並べる、絵の見出し */
export type ArtworkSummary = {
  id: string;
  updatedAt: number;
  shape: Shape;
  thumbnail: Blob;
};

// 端末に残った値は前の版のアプリが書いたものかもしれないので、読むときに確かめる
type Schema = DBSchema & {
  artworks: { key: string; value: unknown };
  summaries: { key: string; value: unknown };
};

const DATABASE = 'artworks';

/** 端末の IndexedDB に置く絵の置き場 */
export class ArtworkStore {
  static async open(name = DATABASE): Promise<ArtworkStore> {
    const db = await openDB<Schema>(name, 1, {
      upgrade(database) {
        database.createObjectStore('artworks');
        database.createObjectStore('summaries');
      },
    });
    return new ArtworkStore(db);
  }

  private readonly db: IDBPDatabase<Schema>;

  private constructor(db: IDBPDatabase<Schema>) {
    this.db = db;
  }

  /** 新しく描き変えた順 */
  async list(): Promise<ArtworkSummary[]> {
    const values = await this.db.getAll('summaries');
    return values
      .flatMap((value) => {
        const summary = decodeSummary(value);
        return summary ? [summary] : [];
      })
      .toSorted((a, b) => b.updatedAt - a.updatedAt);
  }

  /** 読めない絵は null */
  async get(id: string): Promise<Artwork | null> {
    const value = await this.db.get('artworks', id);
    if (value === undefined) return null;
    try {
      return decodeArtwork(value);
    } catch {
      return null;
    }
  }

  async put(summary: ArtworkSummary, artwork: Artwork): Promise<void> {
    const transaction = this.db.transaction(
      ['artworks', 'summaries'],
      'readwrite',
    );
    await Promise.all([
      transaction
        .objectStore('artworks')
        .put(encodeArtwork(artwork), summary.id),
      transaction.objectStore('summaries').put(summary, summary.id),
      transaction.done,
    ]);
  }

  async delete(id: string): Promise<void> {
    const transaction = this.db.transaction(
      ['artworks', 'summaries'],
      'readwrite',
    );
    await Promise.all([
      transaction.objectStore('artworks').delete(id),
      transaction.objectStore('summaries').delete(id),
      transaction.done,
    ]);
  }

  close(): void {
    this.db.close();
  }
}

function decodeSummary(value: unknown): ArtworkSummary | null {
  if (typeof value !== 'object' || value === null) return null;
  if (!('id' in value) || typeof value.id !== 'string') return null;
  if (!('updatedAt' in value) || typeof value.updatedAt !== 'number') {
    return null;
  }
  if (!('thumbnail' in value) || !(value.thumbnail instanceof Blob)) {
    return null;
  }
  if (!('shape' in value)) return null;
  const { shape } = value;
  const known = SHAPES.find((candidate) => candidate === shape);
  if (!known) return null;
  return {
    id: value.id,
    updatedAt: value.updatedAt,
    shape: known,
    thumbnail: value.thumbnail,
  };
}
