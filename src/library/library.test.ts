import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import type { Artwork } from '../engine/artwork';
import { DEFAULT_PALETTE } from '../engine/palettes';
import type { Stroke } from '../engine/stroke';
import { ArtworkStore } from './artwork-store';
import { Library } from './library';
import type { Canvas } from './library';

const EMPTY: Artwork = {
  shape: 'square',
  palette: DEFAULT_PALETTE,
  strokes: [],
};

function stroke(seed: number): Stroke {
  return {
    tool: 'knife',
    size: 'medium',
    seed,
    points: [{ x: 0.5, y: 0.5 }],
  };
}

/** 描いた記録だけを持ち、絵は描かないキャンバス */
class FakeCanvas implements Canvas {
  private current: Artwork = EMPTY;
  private revision = 0;
  private readonly listeners = new Set<() => void>();

  draw(seed: number): void {
    this.edit([...this.current.strokes, stroke(seed)]);
  }

  clear(): void {
    this.edit([]);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): { revision: number } {
    return { revision: this.revision };
  }

  artwork(): Artwork {
    return this.current;
  }

  open(artwork: Artwork): void {
    this.current = artwork;
    this.emit();
  }

  exportPng(): Promise<Blob> {
    return Promise.resolve(new Blob(['thumbnail']));
  }

  private edit(strokes: readonly Stroke[]): void {
    this.current = { ...this.current, strokes };
    this.revision += 1;
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

let databaseCount = 0;
const libraries: Library[] = [];

function setup(database = `test-${String(++databaseCount)}`) {
  const canvas = new FakeCanvas();
  let idCount = 0;
  let clock = 0;
  const library = new Library(() => ArtworkStore.open(database), canvas, {
    delay: 60_000,
    newId: () => `artwork-${String(++idCount)}`,
    now: () => ++clock,
    onSaveError: () => {
      throw new Error('保存に失敗した');
    },
  });
  libraries.push(library);
  return { canvas, library, database };
}

afterEach(() => {
  for (const library of libraries.splice(0)) library.stop();
});

describe('Library', () => {
  it('描いた絵は保存され、次に開くとその絵から始まる', async () => {
    const first = setup();
    await first.library.start();
    first.canvas.draw(1);
    await first.library.flush();
    first.library.stop();

    const second = setup(first.database);
    await second.library.start();

    expect(second.canvas.artwork().strokes).toStrictEqual([stroke(1)]);
    expect(second.library.getSnapshot()).toMatchObject({
      status: 'ready',
      currentId: 'artwork-1',
    });
  });

  it('何も描いていない絵は保存しない', async () => {
    const { library } = setup();
    await library.start();
    await library.flush();

    expect(library.getSnapshot().summaries).toStrictEqual([]);
  });

  it('まっさらにすると保存から消え、もどすと同じ絵として戻る', async () => {
    const { canvas, library } = setup();
    await library.start();
    canvas.draw(1);
    await library.flush();
    canvas.clear();
    await library.flush();
    expect(library.getSnapshot().summaries).toStrictEqual([]);

    canvas.draw(1);
    await library.flush();
    expect(library.getSnapshot().summaries.map(({ id }) => id)).toStrictEqual([
      'artwork-1',
    ]);
  });

  it('あたらしい絵を始めると、前の絵は残り、次の絵は別に保存される', async () => {
    const { canvas, library } = setup();
    await library.start();
    canvas.draw(1);
    await library.startNew({ shape: 'square', palette: DEFAULT_PALETTE });
    expect(canvas.artwork().strokes).toStrictEqual([]);

    canvas.draw(2);
    await library.flush();
    expect(library.getSnapshot().summaries.map(({ id }) => id)).toStrictEqual([
      'artwork-2',
      'artwork-1',
    ]);
  });

  it('ギャラリーの絵を開くと、描いていた絵を保存してから開く', async () => {
    const { canvas, library } = setup();
    await library.start();
    canvas.draw(1);
    await library.startNew({ shape: 'square', palette: DEFAULT_PALETTE });
    canvas.draw(2);
    await library.open('artwork-1');

    expect(canvas.artwork().strokes).toStrictEqual([stroke(1)]);
    expect(library.getSnapshot()).toMatchObject({
      currentId: 'artwork-1',
      summaries: [{ id: 'artwork-2' }, { id: 'artwork-1' }],
    });
  });

  it('開いている絵を消すと、あたらしい絵になる', async () => {
    const { canvas, library } = setup();
    await library.start();
    canvas.draw(1);
    await library.flush();
    await library.remove('artwork-1');

    expect(canvas.artwork().strokes).toStrictEqual([]);
    expect(library.getSnapshot()).toMatchObject({
      currentId: null,
      summaries: [],
    });
  });

  it('読み込んだ絵は、新しい絵として保存して開く', async () => {
    const { canvas, library } = setup();
    await library.start();
    const imported: Artwork = { ...EMPTY, strokes: [stroke(3)] };
    await library.importArtwork(imported);

    expect(canvas.artwork()).toStrictEqual(imported);
    expect(await library.read('artwork-1')).toStrictEqual(imported);
  });

  it('置き場の絵が読めなくても、保存しないまま描ける', async () => {
    const canvas = new FakeCanvas();
    const database = `test-${String(++databaseCount)}`;
    const library = new Library(
      async () =>
        Object.assign(await ArtworkStore.open(database), {
          list: () => Promise.reject(new Error('読めない')),
        }),
      canvas,
    );
    libraries.push(library);
    await library.start();
    canvas.draw(1);
    await library.flush();

    expect(library.getSnapshot().status).toBe('unavailable');
  });

  it('絵を置く場所が開けなくても、保存しないまま描ける', async () => {
    const canvas = new FakeCanvas();
    const library = new Library(
      () => Promise.reject(new Error('IndexedDB が使えない')),
      canvas,
    );
    await library.start();
    canvas.draw(1);
    await library.flush();

    expect(library.getSnapshot().status).toBe('unavailable');
  });
});
