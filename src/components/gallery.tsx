import { Button, Dialog, Drawer, DropdownMenu, Modal } from '@k8ordo/ui';
import { Ellipsis, FileUp, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import type { ArtworkSummary } from '../library/artwork-store';
import type { LibrarySnapshot } from '../library/library';

import styles from './gallery.module.css';

type GalleryProps = {
  isOpen: boolean;
  onClose: () => void;
  library: LibrarySnapshot;
  onNew: () => Promise<void>;
  onOpen: (id: string) => Promise<void>;
  onExport: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onImport: (file: File) => Promise<void>;
};

const DATE_FORMAT = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** 端末に残した絵の一覧。開く・消す・ファイルとの出し入れをする */
export function Gallery({
  isOpen,
  onClose,
  library,
  onNew,
  onOpen,
  onExport,
  onDelete,
  onImport,
}: GalleryProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState<ArtworkSummary | null>(null);
  const ready = library.status === 'ready';

  return (
    <>
      <Drawer
        isOpen={isOpen}
        side="right"
        title="これまでの絵"
        onClose={onClose}
      >
        <div className={styles.body}>
          <div className={styles.actions}>
            <Button
              disabled={!ready}
              size="md"
              startIcon={<Plus aria-hidden size={16} />}
              onAction={onNew}
            >
              あたらしい絵
            </Button>
            <Button
              color="base"
              disabled={!ready}
              size="md"
              startIcon={<FileUp aria-hidden size={16} />}
              variant="outline"
              onClick={() => {
                fileInput.current?.click();
              }}
            >
              ファイルから読む
            </Button>
            <input
              ref={fileInput}
              hidden
              accept=".json,application/json"
              type="file"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void onImport(file);
              }}
            />
          </div>
          <GalleryItems
            library={library}
            onDelete={setDeleting}
            onExport={onExport}
            onOpen={onOpen}
          />
        </div>
      </Drawer>
      <Modal
        isOpen={deleting !== null}
        onClose={() => {
          setDeleting(null);
        }}
      >
        <Dialog.Root role="alertdialog">
          <Dialog.Header
            title="この絵を消しますか？"
            onClose={() => {
              setDeleting(null);
            }}
          />
          <Dialog.Content>
            <p className={styles.confirm}>消した絵は、もとに戻せません。</p>
            <div className={styles.confirmActions}>
              <Button
                color="base"
                variant="outline"
                onClick={() => {
                  setDeleting(null);
                }}
              >
                やめる
              </Button>
              <Button
                onAction={async () => {
                  if (deleting) await onDelete(deleting.id);
                  setDeleting(null);
                }}
              >
                消す
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      </Modal>
    </>
  );
}

type GalleryItemsProps = {
  library: LibrarySnapshot;
  onOpen: (id: string) => Promise<void>;
  onExport: (id: string) => Promise<void>;
  onDelete: (summary: ArtworkSummary) => void;
};

function GalleryItems({
  library,
  onOpen,
  onExport,
  onDelete,
}: GalleryItemsProps) {
  switch (library.status) {
    case 'loading': {
      return null;
    }
    case 'unavailable': {
      return (
        <p className={styles.note}>
          このブラウザでは絵を残せません。描いた絵は「画像でのこす」で保存してください
        </p>
      );
    }
    case 'ready': {
      break;
    }
    default: {
      const unexpected: never = library.status;
      throw new Error(`未対応の状態: ${String(unexpected)}`);
    }
  }
  if (library.summaries.length === 0) {
    return (
      <p className={styles.note}>
        まだ絵がありません。描いた絵は、ここに自動で残ります
      </p>
    );
  }
  return (
    <ul className={styles.grid}>
      {library.summaries.map((summary) => {
        const date = DATE_FORMAT.format(summary.updatedAt);
        return (
          <li key={summary.id} className={styles.item}>
            <button
              aria-current={summary.id === library.currentId}
              aria-label={`${date} の絵を開く`}
              className={styles.thumbnail}
              type="button"
              onClick={() => {
                void onOpen(summary.id);
              }}
            >
              <img
                ref={(image) => {
                  if (!image) return;
                  const url = URL.createObjectURL(summary.thumbnail);
                  image.src = url;
                  return () => {
                    URL.revokeObjectURL(url);
                  };
                }}
                alt=""
                className={styles.image}
              />
            </button>
            <div className={styles.meta}>
              <span className={styles.date}>{date}</span>
              <DropdownMenu.Root placement="bottom-end">
                <DropdownMenu.IconTrigger
                  icon={<Ellipsis aria-hidden size={16} />}
                  label={`${date} の絵の操作`}
                />
                <DropdownMenu.Content>
                  <DropdownMenu.Item
                    label="ファイルに書き出す"
                    onAction={() => {
                      void onExport(summary.id);
                    }}
                  />
                  <DropdownMenu.Item
                    label="消す"
                    onAction={() => {
                      onDelete(summary);
                    }}
                  />
                </DropdownMenu.Content>
              </DropdownMenu.Root>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
