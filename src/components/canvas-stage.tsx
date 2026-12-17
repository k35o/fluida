import type { PointerEvent, ReactNode } from 'react';
import { useCallback } from 'react';

import type { Stage } from '../engine/assist';
import type { PaintSession } from '../engine/session';
import { shapeExtent } from '../engine/shape';
import type { Extent, Shape } from '../engine/shape';
import type { Point, StrokeStyle } from '../engine/stroke';
import type { Sketch } from '../engine/themes';
import { SketchOverlay } from './sketch-view';

import styles from './canvas-stage.module.css';

type CanvasStageProps = {
  session: PaintSession;
  shape: Shape;
  paper: string;
  showWelcome: boolean;
  unsupported: boolean;
  styleForStroke: () => StrokeStyle;
  /** 段階ごとに描いているときの段階。カードのぶん、キャンバスを小さくする */
  stage: Stage | null;
  /** お題の下絵。段階ごとに、その段階で描く所を重ねて見せる */
  sketch: Sketch | null;
  /** キャンバスの下に、キャンバスと同じ幅で並べるもの */
  children: ReactNode;
};

function toPoint(
  canvas: HTMLCanvasElement,
  extent: Extent,
  clientX: number,
  clientY: number,
): Point {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * extent.width,
    y: ((clientY - rect.top) / rect.height) * extent.height,
  };
}

export function CanvasStage({
  session,
  shape,
  paper,
  showWelcome,
  unsupported,
  styleForStroke,
  stage,
  sketch,
  children,
}: CanvasStageProps) {
  const attachCanvas = useCallback(
    (node: HTMLCanvasElement | null) => {
      if (!node) return undefined;
      return session.attach(node);
    },
    [session],
  );

  const extent = shapeExtent(shape);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ポインタが既に非アクティブな場合（合成イベント等）は捕捉なしで続行する
    }
    session.beginStroke(
      styleForStroke(),
      toPoint(event.currentTarget, extent, event.clientX, event.clientY),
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
        toPoint(canvas, extent, move.clientX, move.clientY),
      ),
    );
  };

  const endStroke = () => {
    session.endStroke();
  };

  return (
    <div className={styles.root} data-guide={stage !== null} data-shape={shape}>
      <div className={styles.frame}>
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
        {stage && sketch ? (
          <SketchOverlay shape={shape} sketch={sketch} stage={stage} />
        ) : null}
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
      {children}
    </div>
  );
}
