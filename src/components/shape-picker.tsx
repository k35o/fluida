import { SHAPES } from '../engine/shape';
import type { Shape } from '../engine/shape';

import picker from './picker.module.css';
import styles from './shape-picker.module.css';

type ShapePickerProps = {
  shape: Shape;
  locked: boolean;
  onShapeChange: (shape: Shape) => void;
};

const LABELS = {
  square: { ratio: '1:1', name: '正方形' },
  portrait: { ratio: '4:5', name: '縦長' },
  story: { ratio: '9:16', name: 'もっと縦長' },
  landscape: { ratio: '3:2', name: '横長' },
} as const satisfies Record<Shape, { ratio: string; name: string }>;

export function ShapePicker({
  shape,
  locked,
  onShapeChange,
}: ShapePickerProps) {
  return (
    <fieldset disabled={locked}>
      <legend className={picker.legend}>かたち</legend>
      <div className={styles.grid}>
        {SHAPES.map((id) => (
          <label key={id} className={`${picker.option} ${styles.shape}`}>
            <input
              aria-label={`${LABELS[id].name}（${LABELS[id].ratio}）`}
              checked={shape === id}
              className={picker.srOnly}
              name="shape"
              type="radio"
              value={id}
              onChange={() => {
                onShapeChange(id);
              }}
            />
            <span aria-hidden className={styles.frame} data-shape={id} />
            <span className={styles.ratio}>{LABELS[id].ratio}</span>
          </label>
        ))}
      </div>
      {locked ? (
        <p className={styles.note}>まっさらにすると、かたちを選び直せます</p>
      ) : null}
    </fieldset>
  );
}
