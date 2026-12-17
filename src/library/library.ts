import type { Artwork } from '../engine/artwork';
import type { ArtworkStore, ArtworkSummary } from './artwork-store';

/** Library が絵を読み書きする相手。PaintSession が満たす */
export type Canvas = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => { revision: number };
  artwork: () => Artwork;
  open: (artwork: Artwork) => void;
  exportPng: (longEdge: number) => Promise<Blob>;
};

export type LibraryStatus = 'loading' | 'ready' | 'unavailable';

export type LibrarySnapshot = {
  status: LibraryStatus;
  /** いま開いている絵。まだ保存していない新しい絵なら null */
  currentId: string | null;
  summaries: readonly ArtworkSummary[];
};

type LibraryOptions = {
  /** 描き変えてから保存するまでの間（ミリ秒） */
  delay: number;
  newId: () => string;
  now: () => number;
  onSaveError: () => void;
};

const DEFAULT_OPTIONS: LibraryOptions = {
  delay: 800,
  newId: () => crypto.randomUUID(),
  now: () => Date.now(),
  onSaveError: () => {},
};

const THUMBNAIL_EDGE = 320;

/**
 * 端末に残した絵の一覧。キャンバスの絵を描き変えるたびに保存し、
 * ギャラリーからの絵の切り替えを受け持つ。React へは subscribe / getSnapshot で同期する。
 */
export class Library {
  private readonly openStore: () => Promise<ArtworkStore>;
  private readonly canvas: Canvas;
  private readonly options: LibraryOptions;

  private store: ArtworkStore | null = null;
  private generation = 0;
  private unsubscribe: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private savedRevision: number;
  // 保存と削除は順に終わらせ、古い保存が新しい保存を上書きしないようにする
  private queue: Promise<void> = Promise.resolve();
  private persistRequested = false;

  private readonly listeners = new Set<() => void>();
  private snapshot: LibrarySnapshot = {
    status: 'loading',
    currentId: null,
    summaries: [],
  };

  constructor(
    openStore: () => Promise<ArtworkStore>,
    canvas: Canvas,
    options: Partial<LibraryOptions> = {},
  ) {
    this.openStore = openStore;
    this.canvas = canvas;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.savedRevision = canvas.getSnapshot().revision;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): LibrarySnapshot => this.snapshot;

  /** 置き場を開き、最後に描いた絵を開いて、自動保存を始める */
  async start(): Promise<void> {
    this.generation += 1;
    const { generation } = this;
    const isStale = () => generation !== this.generation;
    let store: ArtworkStore;
    try {
      store = await this.openStore();
    } catch {
      if (!isStale()) this.update({ status: 'unavailable' });
      return;
    }
    if (isStale()) {
      store.close();
      return;
    }
    this.store = store;

    let summaries: ArtworkSummary[];
    let artwork: Artwork | null;
    try {
      summaries = await store.list();
      const first = summaries[0];
      artwork = first ? await store.get(first.id) : null;
    } catch {
      if (!isStale()) {
        store.close();
        this.store = null;
        this.update({ status: 'unavailable' });
      }
      return;
    }
    if (isStale()) return;
    const latest = summaries[0];

    let currentId: string | null = null;
    // 読み込むあいだに描き始めていたら、その絵を消さない
    if (latest && artwork && this.canvas.artwork().strokes.length === 0) {
      this.canvas.open(artwork);
      this.savedRevision = this.canvas.getSnapshot().revision;
      currentId = latest.id;
    }
    this.unsubscribe = this.canvas.subscribe(this.handleChange);
    this.update({ status: 'ready', currentId, summaries });
    this.handleChange();
  }

  /** 自動保存をやめる。保存していない描き変えは保存してから閉じる */
  stop(): void {
    this.generation += 1;
    this.unsubscribe?.();
    this.unsubscribe = null;
    const { store } = this;
    if (!store) return;
    void this.flush().finally(() => {
      store.close();
    });
    this.store = null;
  }

  /** 保存を待っている描き変えを、すぐに保存する */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    const { store } = this;
    const { revision } = this.canvas.getSnapshot();
    if (!store || revision === this.savedRevision) return this.queue;
    this.savedRevision = revision;
    return this.write(store, this.canvas.artwork());
  }

  /** 描いていた絵を保存してから、ギャラリーの絵を開く */
  async open(id: string): Promise<void> {
    const store = this.requireStore();
    await this.flush();
    const artwork = await store.get(id);
    if (!artwork) throw new Error(`絵が読めない: ${id}`);
    this.show(artwork, id);
  }

  /** 描いていた絵を保存してから、同じ形とえのぐばこで、まっさらな絵を始める */
  /** 描いていた絵を保存してから、frame の形とえのぐばこで空の絵を始める */
  async startNew(frame: Pick<Artwork, 'shape' | 'palette'>): Promise<void> {
    await this.flush();
    this.show({ ...frame, strokes: [] }, null);
  }

  async remove(id: string): Promise<void> {
    const store = this.requireStore();
    if (id === this.snapshot.currentId) {
      const { shape, palette } = this.canvas.artwork();
      await this.startNew({ shape, palette });
    }
    await this.enqueue(async () => {
      await store.delete(id);
      this.removeSummary(id);
    });
  }

  /** 描いていた絵を保存してから、ファイルから読んだ絵を新しい絵として開いて保存する */
  async importArtwork(artwork: Artwork): Promise<void> {
    const store = this.requireStore();
    await this.flush();
    this.show(artwork, null);
    await this.write(store, artwork);
  }

  /** 保存した絵を読む。開いている絵なら、描き変えを保存してから読む */
  async read(id: string): Promise<Artwork> {
    const store = this.requireStore();
    if (id === this.snapshot.currentId) await this.flush();
    const artwork = await store.get(id);
    if (!artwork) throw new Error(`絵が読めない: ${id}`);
    return artwork;
  }

  private write(store: ArtworkStore, artwork: Artwork): Promise<void> {
    if (artwork.strokes.length === 0) {
      const id = this.snapshot.currentId;
      if (id === null) return this.queue;
      // id は残し、もどして描きが戻ったら同じ絵として保存しなおす
      return this.enqueue(async () => {
        await store.delete(id);
        this.removeSummary(id);
      });
    }

    const id = this.snapshot.currentId ?? this.options.newId();
    this.update({ currentId: id });
    // 描き変えたときの絵を撮るため、待たずにすぐ書き出しを始める
    const thumbnail = this.canvas.exportPng(THUMBNAIL_EDGE);
    const updatedAt = this.options.now();
    return this.enqueue(async () => {
      const summary: ArtworkSummary = {
        id,
        updatedAt,
        shape: artwork.shape,
        thumbnail: await thumbnail,
      };
      await store.put(summary, artwork);
      this.upsertSummary(summary);
      this.requestPersistence();
    });
  }

  private readonly handleChange = (): void => {
    if (this.canvas.getSnapshot().revision === this.savedRevision) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.options.delay);
  };

  private show(artwork: Artwork, id: string | null): void {
    this.canvas.open(artwork);
    this.savedRevision = this.canvas.getSnapshot().revision;
    this.update({ currentId: id });
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(task).catch(() => {
      this.options.onSaveError();
    });
    return this.queue;
  }

  private requireStore(): ArtworkStore {
    if (!this.store) throw new Error('絵の置き場が開いていない');
    return this.store;
  }

  private requestPersistence(): void {
    if (this.persistRequested) return;
    this.persistRequested = true;
    // 端末の空きが減っても、保存した絵をブラウザが消さないように頼む
    if ('storage' in navigator && 'persist' in navigator.storage) {
      void navigator.storage.persist();
    }
  }

  private upsertSummary(summary: ArtworkSummary): void {
    const rest = this.snapshot.summaries.filter(({ id }) => id !== summary.id);
    this.update({
      summaries: [summary, ...rest].toSorted(
        (a, b) => b.updatedAt - a.updatedAt,
      ),
    });
  }

  private removeSummary(id: string): void {
    this.update({
      summaries: this.snapshot.summaries.filter((summary) => summary.id !== id),
    });
  }

  private update(patch: Partial<LibrarySnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
