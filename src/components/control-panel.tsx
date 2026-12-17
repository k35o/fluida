import { Button, Card, Separator, SparklesIcon } from '@k8ordo/ui';
import { Lightbulb } from 'lucide-react';

import type { InkChoice, Palette, PaletteColors } from '../engine/palettes';
import type { Shape } from '../engine/shape';
import type { Size, Tool } from '../engine/stroke';
import { CustomPaletteEditor } from './custom-palette-editor';
import { InkPicker } from './ink-picker';
import { PalettePicker } from './palette-picker';
import { ShapePicker } from './shape-picker';
import { SizePicker } from './size-picker';
import { ToolPicker } from './tool-picker';

import styles from './control-panel.module.css';

type ControlPanelProps = {
  shape: Shape;
  shapeLocked: boolean;
  onShapeChange: (shape: Shape) => void;
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  size: Size;
  onSizeChange: (size: Size) => void;
  paletteId: string;
  onPaletteChange: (id: string) => void;
  /** 選択中のえのぐばこ（じぶんいろも解決済み） */
  palette: Palette;
  customPalette: Palette;
  onCustomChange: (colors: PaletteColors) => void;
  ink: InkChoice;
  onInkChange: (ink: InkChoice) => void;
  onAuto: () => void;
  /** 段階ごとに描いているあいだは true */
  guiding: boolean;
  onGuide: () => void;
};

export function ControlPanel({
  shape,
  shapeLocked,
  onShapeChange,
  tool,
  onToolChange,
  size,
  onSizeChange,
  paletteId,
  onPaletteChange,
  palette,
  customPalette,
  onCustomChange,
  ink,
  onInkChange,
  onAuto,
  guiding,
  onGuide,
}: ControlPanelProps) {
  return (
    <Card>
      <div className={styles.body}>
        <ShapePicker
          locked={shapeLocked}
          shape={shape}
          onShapeChange={onShapeChange}
        />
        <Separator color="subtle" orientation="horizontal" />
        <div className={styles.group}>
          <ToolPicker tool={tool} onToolChange={onToolChange} />
          <SizePicker size={size} onSizeChange={onSizeChange} />
        </div>
        <Separator color="subtle" orientation="horizontal" />
        <div className={styles.group}>
          <PalettePicker
            custom={customPalette}
            paletteId={paletteId}
            onPaletteChange={onPaletteChange}
          />
          {paletteId === customPalette.id ? (
            <CustomPaletteEditor
              palette={customPalette}
              onChange={onCustomChange}
            />
          ) : null}
          <InkPicker ink={ink} palette={palette} onInkChange={onInkChange} />
        </div>
        <Separator color="subtle" orientation="horizontal" />
        <div className={styles.starters}>
          <Button
            color="secondary"
            disabled={guiding}
            fullWidth
            size="md"
            startIcon={<Lightbulb aria-hidden size={16} />}
            variant="outline"
            onClick={onGuide}
          >
            お題で描く
          </Button>
          <Button
            color="primary"
            fullWidth
            size="md"
            startIcon={<SparklesIcon size="sm" />}
            onClick={onAuto}
          >
            おまかせで描く
          </Button>
        </div>
      </div>
    </Card>
  );
}
