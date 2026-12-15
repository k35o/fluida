import { PAINT_INDICES } from '../engine/palettes';
import type { InkChoice, Palette } from '../engine/palettes';

import styles from './ink-picker.module.css';
import picker from './picker.module.css';

type InkPickerProps = {
  palette: Palette;
  ink: InkChoice;
  onInkChange: (ink: InkChoice) => void;
};

export function InkPicker({ palette, ink, onInkChange }: InkPickerProps) {
  const swatches = [
    ...PAINT_INDICES.map((index) => ({
      choice: index,
      color: palette.paints[index],
      label: `えのぐ ${index + 1}`,
    })),
    { choice: 'accent', color: palette.accent, label: 'さし色' },
    { choice: 'paper', color: palette.paper, label: 'キャンバスの色' },
  ] as const satisfies ReadonlyArray<{
    choice: InkChoice;
    color: string;
    label: string;
  }>;

  return (
    <fieldset>
      <legend className={picker.legend}>いろ</legend>
      <div className={styles.choices}>
        <label className={`${picker.option} ${styles.cycle}`}>
          <input
            aria-label="じゅんばん（塗るたびにえのぐ4色がめぐる）"
            checked={ink === 'auto'}
            className={picker.srOnly}
            name="ink"
            type="radio"
            value="auto"
            onChange={() => {
              onInkChange('auto');
            }}
          />
          じゅんばん
        </label>
        <div className={styles.swatches}>
          {swatches.map(({ choice, color, label }) => (
            <label
              key={choice}
              className={`${picker.swatch} ${choice === 'accent' ? styles.accent : ''}`}
              style={{ backgroundColor: color }}
            >
              <input
                aria-label={label}
                checked={ink === choice}
                className={picker.srOnly}
                name="ink"
                type="radio"
                value={choice}
                onChange={() => {
                  onInkChange(choice);
                }}
              />
              <span className={picker.srOnly}>{label}</span>
            </label>
          ))}
        </div>
      </div>
      <p className={styles.note}>
        じゅんばんは、塗るたびにえのぐ4色がめぐる。右のふたつは、さし色とキャンバスの色
      </p>
    </fieldset>
  );
}
