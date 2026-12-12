import type { Size } from '../engine/stroke';

import picker from './picker.module.css';
import styles from './size-picker.module.css';

type SizePickerProps = {
  size: Size;
  onSizeChange: (size: Size) => void;
};

const SIZES = [
  { id: 'small', label: '小' },
  { id: 'medium', label: '中' },
  { id: 'large', label: '大' },
] as const satisfies ReadonlyArray<{ id: Size; label: string }>;

export function SizePicker({ size, onSizeChange }: SizePickerProps) {
  return (
    <fieldset>
      <legend className={picker.legend}>おおきさ</legend>
      <div className={styles.row}>
        {SIZES.map(({ id, label }) => (
          <label key={id} className={`${picker.option} ${styles.size}`}>
            <input
              checked={size === id}
              className={picker.srOnly}
              name="size"
              type="radio"
              value={id}
              onChange={() => {
                onSizeChange(id);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
