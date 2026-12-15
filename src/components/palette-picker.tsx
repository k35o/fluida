import { PAINT_INDICES, PALETTES } from '../engine/palettes';
import type { Palette } from '../engine/palettes';

import styles from './palette-picker.module.css';
import picker from './picker.module.css';

type PalettePickerProps = {
  paletteId: string;
  custom: Palette;
  onPaletteChange: (id: string) => void;
};

export function PalettePicker({
  paletteId,
  custom,
  onPaletteChange,
}: PalettePickerProps) {
  const options = [...PALETTES, custom];
  return (
    <fieldset>
      <legend className={picker.legend}>えのぐばこ</legend>
      <div className={styles.grid}>
        {options.map((palette) => (
          <label
            key={palette.id}
            className={`${picker.option} ${styles.palette}`}
            data-wide={palette.id === custom.id}
            title={palette.description}
          >
            <input
              aria-label={`${palette.name}（${palette.description}）`}
              checked={paletteId === palette.id}
              className={picker.srOnly}
              name="palette"
              type="radio"
              value={palette.id}
              onChange={() => {
                onPaletteChange(palette.id);
              }}
            />
            <span className={styles.name}>{palette.name}</span>
            <span
              className={styles.strip}
              style={{ backgroundColor: palette.paper }}
            >
              {PAINT_INDICES.map((index) => (
                <span
                  key={index}
                  className={styles.dot}
                  style={{ backgroundColor: palette.paints[index] }}
                />
              ))}
              <span
                className={`${styles.dot} ${styles.accent}`}
                style={{ backgroundColor: palette.accent }}
              />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
