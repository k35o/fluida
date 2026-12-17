import { Button, Dialog, Modal } from '@k8ordo/ui';
import { Pencil, Shuffle } from 'lucide-react';

import { findPalette } from '../engine/palettes';
import { themeAt } from '../engine/themes';
import type { Theme } from '../engine/themes';
import { SketchPreview } from './sketch-view';

import styles from './theme-dialog.module.css';

type ThemeDialogProps = {
  /** 見せているお題の番号。閉じているときは null */
  index: number | null;
  onShuffle: () => void;
  onDraw: (theme: Theme) => void;
  onClose: () => void;
};

/** お題を引いて、そのお題で描くか、お題なしで描くかを選ぶ */
export function ThemeDialog({
  index,
  onShuffle,
  onDraw,
  onClose,
}: ThemeDialogProps) {
  const theme = index === null ? null : themeAt(index);
  return (
    <Modal isOpen={theme !== null} onClose={onClose}>
      {theme ? (
        <Dialog.Root>
          <Dialog.Header title="お題で描く" onClose={onClose} />
          <Dialog.Content>
            <div className={styles.body}>
              <SketchPreview
                palette={findPalette(theme.paletteId)}
                shape={theme.shape}
                sketch={theme.sketch}
              />
              <div className={styles.theme}>
                <p className={styles.title}>{theme.title}</p>
                <p className={styles.note}>
                  この下絵とえのぐばこで、段階ごとに描いていく。描いていない所は、おてつだいが下絵に沿って仕上げる。
                </p>
              </div>
              <div className={styles.actions}>
                <Button
                  color="base"
                  size="md"
                  startIcon={<Shuffle aria-hidden size={16} />}
                  variant="skeleton"
                  onClick={onShuffle}
                >
                  引き直す
                </Button>
                <div className={styles.forward}>
                  <Button
                    color="secondary"
                    size="md"
                    variant="outline"
                    onClick={onClose}
                  >
                    じゆうに描く
                  </Button>
                  <Button
                    color="primary"
                    size="md"
                    startIcon={<Pencil aria-hidden size={16} />}
                    onClick={() => {
                      onDraw(theme);
                    }}
                  >
                    このお題で描く
                  </Button>
                </div>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      ) : null}
    </Modal>
  );
}
