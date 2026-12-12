import { Paintbrush, Signature, Slice } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { Tool } from '../engine/stroke';

import picker from './picker.module.css';
import styles from './tool-picker.module.css';

type ToolPickerProps = {
  tool: Tool;
  onToolChange: (tool: Tool) => void;
};

const TOOLS = [
  { id: 'place', label: 'のせる', icon: Paintbrush },
  { id: 'knife', label: 'へら', icon: Slice },
  { id: 'scratch', label: 'ひっかき', icon: Signature },
] as const satisfies ReadonlyArray<{
  id: Tool;
  label: string;
  icon: LucideIcon;
}>;

export function ToolPicker({ tool, onToolChange }: ToolPickerProps) {
  return (
    <fieldset>
      <legend className={picker.legend}>どうぐ</legend>
      <div className={styles.grid}>
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <label key={id} className={`${picker.option} ${styles.tool}`}>
            <input
              aria-label={label}
              checked={tool === id}
              className={picker.srOnly}
              name="tool"
              type="radio"
              value={id}
              onChange={() => {
                onToolChange(id);
              }}
            />
            <Icon aria-hidden size={20} />
            <span className={styles.label}>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
