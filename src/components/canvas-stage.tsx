import type { PointerEvent } from 'react';
import { useCallback } from 'react';

import type { PaintSession } from '../engine/session';
import type { Point, StrokeStyle } from '../engine/stroke';

import styles from './canvas-stage.module.css';

type CanvasStageProps = {
  session: PaintSession;
  paper: string;
  showWelcome: boolean;
  unsupported: boolean;
  styleForStroke: () => StrokeStyle;
};

function toPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): Point {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) / rect.width,
    y: (clientY - rect.top) / rect.height,
  };
}

export function CanvasStage({
  session,
  paper,
  showWelcome,
  unsupported,
  styleForStroke,
}: CanvasStageProps) {
  const attachCanvas = useCallback(
    (node: HTMLCanvasElement | null) => {
      if (!node) return undefined;
      return session.attach(node);
    },
    [session],
  );

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ポインタが既に非アクティブな場合（合成イベント等）は捕捉なしで続行する
    }
    session.beginStroke(
      styleForStroke(),
      toPoint(event.currentTarget, event.clientX, event.clientY),
    );
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary) return;
    const canvas = event.currentTarget;
    // 滑らかな軌跡のため、フレーム間に間引かれたポインタ位置も拾う
    const moves =
      typeof event.nativeEvent.getCoalescedEvents === 'function'
        ? event.nativeEvent.getCoalescedEvents()
        : [];
    session.extendStroke(
      (moves.length > 0 ? moves : [event.nativeEvent]).map((move) =>
        toPoint(canvas, move.clientX, move.clientY),
      ),
    );
  };

  const endStroke = () => {
    session.endStroke();
  };

  return (
    <div className={styles.root}>
      <canvas
        ref={attachCanvas}
        aria-label="えのぐあそびのキャンバス。ポインターでえのぐをのせたり、へらでのばしたり、ひっかいたりして描く"
        className={styles.canvas}
        style={{ backgroundColor: paper }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onLostPointerCapture={endStroke}
      />
      <div
        aria-hidden
        className={styles.welcome}
        data-visible={showWelcome && !unsupported}
      >
        <p className={styles.welcomeTitle}>
          えのぐをのせて、へらでのばしてみよう
        </p>
        <p className={styles.welcomeNote}>
          さいごに「ひっかき」で線を入れると、絵がしまる
        </p>
      </div>
      {unsupported ? (
        <div className={styles.unsupported}>
          <p className={styles.unsupportedText}>
            このブラウザでは WebGPU が使えないため、描けません。
          </p>
          <p className={styles.unsupportedText}>
            iOS 26 以降の Safari か、Chrome でお試しください。
          </p>
        </div>
      ) : null}
    </div>
  );
}
