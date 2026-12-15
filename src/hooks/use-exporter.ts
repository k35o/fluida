import { useToast } from '@k8ordo/ui';
import { useRef, useState } from 'react';

import type { PaintSession } from '../engine/session';
import {
  downloadBlob,
  prefersShareSheet,
  saveOrShare,
} from '../helpers/share-file';
import { timestamp } from '../helpers/timestamp';

export type ExportKind = 'image' | 'video';

export type ExportState =
  | { status: 'idle' }
  /** 画像か動画かを選んでもらっている */
  | { status: 'choosing' }
  /** progress は 0〜1。わからないときは null */
  | { status: 'rendering'; kind: ExportKind; progress: number | null }
  /** 書き出し終えて、共有シートを開く操作を待っている */
  | { status: 'ready'; kind: ExportKind; blob: Blob };

const DONE_MESSAGE = {
  image: '画像をのこしました',
  video: '動画をのこしました',
} satisfies Record<ExportKind, string>;

const EXTENSION = {
  image: 'png',
  video: 'mp4',
} satisfies Record<ExportKind, string>;

/** 絵を大きな画像や動画に書き出して、端末にのこす */
export function useExporter(session: PaintSession) {
  const { open: openToast } = useToast();
  const [state, setState] = useState<ExportState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  const finish = async (kind: ExportKind, blob: Blob) => {
    const result = await saveOrShare(blob, filename(kind));
    if (result !== 'canceled') openToast('success', DONE_MESSAGE[kind]);
  };

  const choose = () => {
    setState({ status: 'choosing' });
  };

  const start = async (kind: ExportKind) => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({
      status: 'rendering',
      kind,
      progress: kind === 'video' ? 0 : null,
    });
    try {
      const blob =
        kind === 'image'
          ? await session.exportLargePng()
          : await session.exportVideo((progress) => {
              if (!controller.signal.aborted) {
                setState({ status: 'rendering', kind, progress });
              }
            }, controller.signal);
      if (controller.signal.aborted) {
        setState({ status: 'idle' });
        return;
      }
      // 共有シートは操作の直後にしか開けないので、書き出しのあとにもう一度押してもらう
      if (prefersShareSheet()) {
        setState({ status: 'ready', kind, blob });
        return;
      }
      setState({ status: 'idle' });
      downloadBlob(blob, filename(kind));
      openToast('success', DONE_MESSAGE[kind]);
    } catch {
      setState({ status: 'idle' });
      if (controller.signal.aborted) return;
      openToast('error', 'のこせませんでした。もう一度ためしてください');
    }
  };

  const share = async () => {
    if (state.status !== 'ready') return;
    setState({ status: 'idle' });
    try {
      await finish(state.kind, state.blob);
    } catch {
      openToast('error', 'のこせませんでした。もう一度ためしてください');
    }
  };

  // 書き出しているあいだは、止まるまでダイアログを閉じない。
  // 閉じても描き直しが終わるまでは絵を描き変えられないため
  const cancel = () => {
    if (state.status === 'rendering') {
      controllerRef.current?.abort();
      return;
    }
    setState({ status: 'idle' });
  };

  return { state, choose, start, share, cancel };
}

function filename(kind: ExportKind): string {
  return `matiere-${timestamp()}.${EXTENSION[kind]}`;
}
