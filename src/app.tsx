import { Button, IconButton, useToast } from '@k8ordo/ui';
import { Download, Eraser, Images, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { CanvasStage } from './components/canvas-stage';
import { ControlPanel } from './components/control-panel';
import { ExportDialog } from './components/export-dialog';
import { Gallery } from './components/gallery';
import { GuideCard } from './components/guide-card';
import { STAGE_GUIDES } from './components/stage-guides';
import { ThemeDialog } from './components/theme-dialog';
import { decodeArtwork, encodeArtwork } from './engine/artwork';
import { STAGES } from './engine/assist';
import type { Stage } from './engine/assist';
import {
  contrastPair,
  CUSTOM_PALETTE_ID,
  customPalette,
  DEFAULT_PALETTE,
  findPalette,
  inkColor,
} from './engine/palettes';
import type { InkChoice, PaletteColors } from './engine/palettes';
import { PaintSession } from './engine/session';
import type { Size, StrokeStyle, Tool } from './engine/stroke';
import { THEMES } from './engine/themes';
import type { Theme } from './engine/themes';
import { downloadBlob } from './helpers/share-file';
import { timestamp } from './helpers/timestamp';
import { useCustomPalette } from './hooks/use-custom-palette';
import { useExporter } from './hooks/use-exporter';
import { ArtworkStore } from './library/artwork-store';
import { Library } from './library/library';

import styles from './app.module.css';

const HINTS = {
  place: 'なぞると、えのぐがのる',
  knife: 'えのぐの上からなぞると、へらで運んでのばせる',
  scratch: 'なぞると、細い線をひっかける',
} satisfies Record<Tool, string>;

export function App() {
  const { open: openToast } = useToast();
  // 一度だけ作って差し替えないので setter を持たない。render 中に ref を読む遅延初期化は
  // React Compiler の規則に触れる
  // oxlint-disable-next-line react/hook-use-state
  const [session] = useState(
    () =>
      new PaintSession({
        shape: 'square',
        palette: DEFAULT_PALETTE,
        strokes: [],
      }),
  );
  // oxlint-disable-next-line react/hook-use-state
  const [library] = useState(
    () =>
      new Library(() => ArtworkStore.open(), session, {
        onSaveError: () => {
          openToast('error', '絵を端末に残せませんでした');
        },
      }),
  );

  const [tool, setTool] = useState<Tool>('place');
  const [size, setSize] = useState<Size>('medium');
  const [ink, setInk] = useState<InkChoice>('auto');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [themeIndex, setThemeIndex] = useState<number | null>(null);
  const inkCursor = useRef(0);

  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const exporter = useExporter(session);
  const shelf = useSyncExternalStore(library.subscribe, library.getSnapshot);
  const [storedCustom, saveCustom] = useCustomPalette();
  const { palette } = snapshot;
  const customPaletteShown =
    palette.id === CUSTOM_PALETTE_ID ? palette : storedCustom;

  useEffect(() => {
    void library.start();
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') void library.flush();
    };
    document.addEventListener('visibilitychange', flushWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden);
      library.stop();
    };
  }, [library]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== 'z') return;
      event.preventDefault();
      if (event.shiftKey) {
        session.redo();
      } else {
        session.undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [session]);

  const nextColor = (): string => {
    const color = inkColor(palette, ink, inkCursor.current);
    if (ink === 'auto') inkCursor.current += 1;
    return color;
  };

  const styleForStroke = (): StrokeStyle => {
    switch (tool) {
      case 'place': {
        return { tool, size, color: nextColor() };
      }
      case 'knife': {
        return { tool, size };
      }
      case 'scratch': {
        return { tool, size, ...contrastPair(palette) };
      }
      default: {
        const unexpected: never = tool;
        throw new Error(`未対応の道具: ${String(unexpected)}`);
      }
    }
  };

  const handlePaletteChange = (id: string) => {
    if (id === palette.id) return;
    // 開いた絵のじぶんいろは、ほかのえのぐばこに替えても次に選んだとき戻るように残す
    if (palette.id === CUSTOM_PALETTE_ID) {
      const { paper, paints, accent } = palette;
      saveCustom({ paper, paints, accent });
    }
    session.setPalette(
      id === CUSTOM_PALETTE_ID ? storedCustom : findPalette(id),
    );
  };

  const handleCustomChange = (colors: PaletteColors) => {
    saveCustom(colors);
    session.setPalette(customPalette(colors));
  };

  const handleOpen = async (id: string) => {
    setGalleryOpen(false);
    if (id === shelf.currentId) return;
    try {
      await library.open(id);
    } catch {
      openToast('error', '絵を開けませんでした');
    }
  };

  const openThemes = () => {
    setThemeIndex(Math.floor(Math.random() * THEMES.length));
  };

  const handleNew = async () => {
    setGalleryOpen(false);
    await library.startNew({ shape: snapshot.shape, palette });
    openThemes();
  };

  const handleThemeDraw = async (theme: Theme) => {
    setThemeIndex(null);
    await library.startNew({
      shape: theme.shape,
      palette: findPalette(theme.paletteId),
    });
    session.startGuide(theme.sketch);
    enterStage(STAGES[0]);
  };

  const handleExport = async (id: string) => {
    try {
      const artwork = await library.read(id);
      const blob = new Blob([JSON.stringify(encodeArtwork(artwork))], {
        type: 'application/json',
      });
      downloadBlob(blob, `matiere-${timestamp()}.json`);
    } catch {
      openToast('error', 'ファイルに書き出せませんでした');
    }
  };

  const handleDelete = async (id: string) => {
    await library.remove(id);
    openToast('info', '絵を消しました');
  };

  const handleImport = async (file: File) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      openToast('error', '読めないファイルです');
      return;
    }
    try {
      const artwork = decodeArtwork(parsed);
      setGalleryOpen(false);
      await library.importArtwork(artwork);
      openToast('success', 'ファイルの絵を開きました');
    } catch {
      openToast('error', 'このファイルの絵は読めません');
    }
  };

  const handleAuto = () => {
    const replaced = !snapshot.isEmpty;
    session.drawAuto(palette);
    if (replaced) {
      openToast('info', 'おまかせの絵に置き換えました。「もどす」で戻せます');
    }
  };

  const enterStage = (stage: Stage) => {
    const guide = STAGE_GUIDES[stage];
    setTool(guide.tool);
    setSize(guide.size);
    setInk(guide.ink);
  };

  const handleNextStage = (stage: Stage) => {
    const next = STAGES[STAGES.indexOf(stage) + 1];
    session.nextStage();
    if (next) {
      enterStage(next);
    } else {
      openToast('success', 'できあがり。「のこす」で書き出せます');
    }
  };

  // まっさらにする操作は「もどす」で完全に復元できるため、
  // 確認ダイアログで止めずに即実行し、トーストで戻し方を案内する
  const handleClear = () => {
    session.clear();
    openToast('info', 'まっさらにしました。「もどす」で戻せます');
  };

  return (
    <div className={styles.root}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <h1 className={styles.wordmark}>matière</h1>
            <p className={styles.tagline}>へらで描く、えのぐあそび</p>
          </div>
          <div className={styles.actions}>
            <IconButton
              color="transparent"
              label="これまでの絵"
              onClick={() => {
                setGalleryOpen(true);
              }}
            >
              <Images aria-hidden size={20} />
            </IconButton>
            <IconButton
              color="transparent"
              disabled={!snapshot.canUndo}
              label="もどす"
              onClick={() => {
                session.undo();
              }}
            >
              <Undo2 aria-hidden size={20} />
            </IconButton>
            <IconButton
              color="transparent"
              disabled={!snapshot.canRedo}
              label="やりなおす"
              onClick={() => {
                session.redo();
              }}
            >
              <Redo2 aria-hidden size={20} />
            </IconButton>
            <IconButton
              color="transparent"
              disabled={snapshot.isEmpty}
              label="まっさらにする"
              onClick={handleClear}
            >
              <Eraser aria-hidden size={20} />
            </IconButton>
            <div aria-hidden className={styles.divider} />
            <Button
              color="primary"
              disabled={snapshot.isEmpty || snapshot.status !== 'ready'}
              size="md"
              startIcon={<Download aria-hidden size={16} />}
              onClick={exporter.choose}
            >
              のこす
            </Button>
          </div>
        </header>
        <main className={styles.main}>
          <section className={styles.stage}>
            <CanvasStage
              paper={palette.paper}
              session={session}
              shape={snapshot.shape}
              showWelcome={
                snapshot.isEmpty &&
                !snapshot.canUndo &&
                snapshot.stage === null &&
                shelf.status !== 'loading'
              }
              styleForStroke={styleForStroke}
              unsupported={snapshot.status === 'unsupported'}
              sketch={snapshot.sketch}
              stage={snapshot.stage}
            >
              {snapshot.stage ? (
                <GuideCard
                  stage={snapshot.stage}
                  onAssist={() => {
                    session.assist();
                  }}
                  onEnd={() => {
                    session.endGuide();
                  }}
                  onNext={() => {
                    if (snapshot.stage) handleNextStage(snapshot.stage);
                  }}
                />
              ) : (
                <p className={styles.hint}>{HINTS[tool]}</p>
              )}
            </CanvasStage>
          </section>
          <div className={styles.panel}>
            <ControlPanel
              customPalette={customPaletteShown}
              shape={snapshot.shape}
              shapeLocked={!snapshot.isEmpty}
              guiding={snapshot.stage !== null}
              onAuto={handleAuto}
              onGuide={openThemes}
              onShapeChange={(shape) => {
                session.setShape(shape);
              }}
              ink={ink}
              palette={palette}
              paletteId={palette.id}
              size={size}
              tool={tool}
              onCustomChange={handleCustomChange}
              onInkChange={setInk}
              onPaletteChange={handlePaletteChange}
              onSizeChange={setSize}
              onToolChange={setTool}
            />
          </div>
        </main>
      </div>
      <ExportDialog
        state={exporter.state}
        onCancel={exporter.cancel}
        onChoose={(kind) => {
          void exporter.start(kind);
        }}
        onShare={() => {
          void exporter.share();
        }}
      />
      <ThemeDialog
        index={themeIndex}
        onClose={() => {
          setThemeIndex(null);
        }}
        onDraw={(theme) => {
          void handleThemeDraw(theme);
        }}
        onShuffle={() => {
          setThemeIndex((index) => (index ?? 0) + 1);
        }}
      />
      <Gallery
        isOpen={galleryOpen}
        library={shelf}
        onClose={() => {
          setGalleryOpen(false);
        }}
        onDelete={handleDelete}
        onExport={handleExport}
        onImport={handleImport}
        onNew={handleNew}
        onOpen={handleOpen}
      />
    </div>
  );
}
