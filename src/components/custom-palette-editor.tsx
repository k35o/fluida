import { PAINT_INDICES, PALETTES, withPaint } from '../engine/palettes';
import type { Palette, PaletteColors } from '../engine/palettes';

import styles from './custom-palette-editor.module.css';

type CustomPaletteEditorProps = {
  palette: Palette;
  onChange: (colors: PaletteColors) => void;
};

/** じぶんいろをえらぶエディタ。えのぐ4色とさし色とキャンバスの色 */
export function CustomPaletteEditor({
  palette,
  onChange,
}: CustomPaletteEditorProps) {
  const colors: PaletteColors = {
    paper: palette.paper,
    paints: palette.paints,
    accent: palette.accent,
  };

  return (
    <div className={styles.root}>
      <p className={styles.title}>じぶんいろをえらぶ</p>
      <div className={styles.row}>
        {PAINT_INDICES.map((index) => (
          <input
            key={index}
            aria-label={`えのぐ ${index + 1} の色`}
            className={styles.picker}
            type="color"
            value={palette.paints[index]}
            onChange={(event) => {
              onChange({
                ...colors,
                paints: withPaint(palette.paints, index, event.target.value),
              });
            }}
          />
        ))}
        <span aria-hidden className={styles.divider} />
        <input
          aria-label="さし色"
          className={styles.picker}
          type="color"
          value={palette.accent}
          onChange={(event) => {
            onChange({ ...colors, accent: event.target.value });
          }}
        />
        <span aria-hidden className={styles.divider} />
        <input
          aria-label="キャンバスの色"
          className={styles.picker}
          type="color"
          value={palette.paper}
          onChange={(event) => {
            onChange({ ...colors, paper: event.target.value });
          }}
        />
      </div>
      <p className={styles.note}>左からえのぐ4色、さし色、キャンバスの色</p>
      <div className={styles.presets}>
        <span className={styles.presetsLabel}>下敷きにする:</span>
        {PALETTES.map((preset) => (
          <button
            key={preset.id}
            className={styles.preset}
            type="button"
            onClick={() => {
              onChange({
                paper: preset.paper,
                paints: preset.paints,
                accent: preset.accent,
              });
            }}
          >
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}
