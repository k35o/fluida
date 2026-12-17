import { assistStage, STAGES } from './assist';
import type { Palette } from './palettes';
import { seededRandom } from './random';
import type { Extent } from './shape';
import type { Stroke } from './stroke';

/**
 * おまかせの絵のひと筆の列。どの段階も人が描かずに、おてつだいだけで
 * 仕上げる。同じ引数からは同じ列ができる。
 */
export function generateAuto(
  palette: Palette,
  extent: Extent,
  seed: number,
): Stroke[] {
  const random = seededRandom(seed);
  const strokes: Stroke[] = [];
  for (const stage of STAGES) {
    strokes.push(
      ...assistStage({
        stage,
        mine: [],
        strokes,
        palette,
        extent,
        sketch: null,
        seed: Math.floor(random() * 2 ** 32),
      }),
    );
  }
  return strokes;
}
