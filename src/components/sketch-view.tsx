import type { Stage } from '../engine/assist';
import type { Palette } from '../engine/palettes';
import { shapeExtent } from '../engine/shape';
import type { Shape } from '../engine/shape';
import type { Sketch } from '../engine/themes';

import styles from './sketch-view.module.css';

const BAND_OFFSETS = [-0.36, -0.18, 0, 0.18, 0.36];

type Band = { x1: number; y1: number; x2: number; y2: number };

function bands(sketch: Sketch, shape: Shape): Band[] {
  const { width, height } = shapeExtent(shape);
  const reach = Math.hypot(width, height);
  const dir = { x: Math.cos(sketch.angle), y: Math.sin(sketch.angle) };
  const normal = { x: -dir.y, y: dir.x };
  return BAND_OFFSETS.map((offset) => {
    const cx = width / 2 + normal.x * offset * reach;
    const cy = height / 2 + normal.y * offset * reach;
    return {
      x1: cx - dir.x * reach,
      y1: cy - dir.y * reach,
      x2: cx + dir.x * reach,
      y2: cy + dir.y * reach,
    };
  });
}

type SketchOverlayProps = { sketch: Sketch; shape: Shape; stage: Stage };

/** 段階ごとに、その段階で描く所の下絵をキャンバスに重ねる。書き出す絵には入らない */
export function SketchOverlay({ sketch, shape, stage }: SketchOverlayProps) {
  const { width, height } = shapeExtent(shape);
  return (
    <svg
      aria-hidden
      className={styles.overlay}
      viewBox={`0 0 ${width} ${height}`}
    >
      {stage === 'ground'
        ? bands(sketch, shape).map((band) => (
            <line
              key={`${band.x1}-${band.y1}`}
              className={styles.guide}
              {...band}
            />
          ))
        : null}
      {stage === 'masses'
        ? sketch.masses.map((mass) => (
            <circle
              key={`${mass.x}-${mass.y}`}
              className={styles.guide}
              cx={mass.x * width}
              cy={mass.y * height}
              r={0.09}
            />
          ))
        : null}
      {stage === 'accent' ? (
        <circle
          className={styles.guide}
          cx={sketch.accent.x * width}
          cy={sketch.accent.y * height}
          r={0.045}
        />
      ) : null}
    </svg>
  );
}

type SketchPreviewProps = { sketch: Sketch; shape: Shape; palette: Palette };

/** お題の下絵を、えのぐばこの色で小さく描いた見本 */
export function SketchPreview({ sketch, shape, palette }: SketchPreviewProps) {
  const { width, height } = shapeExtent(shape);
  return (
    <svg
      aria-hidden
      className={styles.preview}
      data-shape={shape}
      viewBox={`0 0 ${width} ${height}`}
    >
      <rect fill={palette.paper} height={height} width={width} />
      {bands(sketch, shape).map((band, index) => (
        <line
          key={`${band.x1}-${band.y1}`}
          stroke={palette.paints[index % palette.paints.length]}
          strokeLinecap="round"
          strokeWidth={0.16}
          {...band}
        />
      ))}
      {sketch.masses.map((mass, index) => (
        <circle
          key={`${mass.x}-${mass.y}`}
          cx={mass.x * width}
          cy={mass.y * height}
          fill={palette.paints[(index + 2) % palette.paints.length]}
          r={0.09}
        />
      ))}
      <circle
        cx={sketch.accent.x * width}
        cy={sketch.accent.y * height}
        fill={palette.accent}
        r={0.045}
      />
    </svg>
  );
}
