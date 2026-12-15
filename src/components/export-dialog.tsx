import { Button, Dialog, Modal, Progress } from '@k8ordo/ui';
import { Clapperboard, Image } from 'lucide-react';
import type { ReactNode } from 'react';

import type { ExportKind, ExportState } from '../hooks/use-exporter';

import styles from './export-dialog.module.css';

type ExportDialogProps = {
  state: ExportState;
  onChoose: (kind: ExportKind) => void;
  onShare: () => void;
  onCancel: () => void;
};

const KINDS = [
  {
    kind: 'image',
    label: '画像',
    note: '長い辺が 4096 ピクセルの PNG',
    icon: <Image aria-hidden size={20} />,
  },
  {
    kind: 'video',
    label: '動画',
    note: '描いた順に絵ができていく、15 秒の MP4',
    icon: <Clapperboard aria-hidden size={20} />,
  },
] as const satisfies ReadonlyArray<{
  kind: ExportKind;
  label: string;
  note: string;
  icon: ReactNode;
}>;

const RENDERING_TITLE = {
  image: '画像にしています',
  video: '動画にしています',
} satisfies Record<ExportKind, string>;

const READY_TITLE = {
  image: '画像ができました',
  video: '動画ができました',
} satisfies Record<ExportKind, string>;

/** 画像か動画かを選び、書き出しの進み具合と、できあがったあとの「のこす」を出す */
export function ExportDialog({
  state,
  onChoose,
  onShare,
  onCancel,
}: ExportDialogProps) {
  return (
    <Modal isOpen={state.status !== 'idle'} onClose={onCancel}>
      {state.status === 'idle' ? null : (
        <Dialog.Root>
          <Dialog.Header title={title(state)} onClose={onCancel} />
          <Dialog.Content>
            <Body state={state} onChoose={onChoose} />
            <div className={styles.actions}>
              <Button color="base" variant="outline" onClick={onCancel}>
                やめる
              </Button>
              {state.status === 'ready' ? (
                <Button onClick={onShare}>のこす</Button>
              ) : null}
            </div>
          </Dialog.Content>
        </Dialog.Root>
      )}
    </Modal>
  );
}

type OpenState = Exclude<ExportState, { status: 'idle' }>;

function title(state: OpenState): string {
  switch (state.status) {
    case 'choosing': {
      return 'どの形でのこしますか';
    }
    case 'rendering': {
      return RENDERING_TITLE[state.kind];
    }
    case 'ready': {
      return READY_TITLE[state.kind];
    }
    default: {
      const unexpected: never = state;
      throw new Error(`未対応の状態: ${JSON.stringify(unexpected)}`);
    }
  }
}

function Body({
  state,
  onChoose,
}: {
  state: OpenState;
  onChoose: (kind: ExportKind) => void;
}) {
  switch (state.status) {
    case 'choosing': {
      return (
        <div className={styles.choices}>
          {KINDS.map(({ kind, label, note, icon }) => (
            <button
              key={kind}
              className={styles.choice}
              type="button"
              onClick={() => {
                onChoose(kind);
              }}
            >
              <span className={styles.choiceIcon}>{icon}</span>
              <span className={styles.choiceText}>
                <span className={styles.choiceLabel}>{label}</span>
                <span className={styles.choiceNote}>{note}</span>
              </span>
            </button>
          ))}
        </div>
      );
    }
    case 'rendering': {
      return state.progress === null ? (
        <Progress label={RENDERING_TITLE[state.kind]} />
      ) : (
        <Progress
          label={RENDERING_TITLE[state.kind]}
          max={1}
          value={state.progress}
        />
      );
    }
    case 'ready': {
      return <p className={styles.note}>端末にのこすか、そのまま送れます。</p>;
    }
    default: {
      const unexpected: never = state;
      throw new Error(`未対応の状態: ${JSON.stringify(unexpected)}`);
    }
  }
}
