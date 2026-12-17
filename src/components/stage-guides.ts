import type { Stage } from '../engine/assist';
import type { InkChoice } from '../engine/palettes';
import type { Size, Tool } from '../engine/stroke';

type StageGuide = {
  label: string;
  hint: string;
  tool: Tool;
  size: Size;
  ink: InkChoice;
};

/** 段階ごとの呼び名と案内、その段階に入ったときに持たせる道具 */
export const STAGE_GUIDES = {
  ground: {
    label: 'したぬり',
    hint: '大きな筆で、好きな向きにキャンバスを塗ろう。塗り残しは、おてつだいが埋めてへらでならす。',
    tool: 'place',
    size: 'large',
    ink: 'auto',
  },
  masses: {
    label: 'かたまり',
    hint: '見せたい所に、えのぐをぽんと置こう。おてつだいが、へらで引きのばす。',
    tool: 'place',
    size: 'medium',
    ink: 'auto',
  },
  accent: {
    label: 'さし色',
    hint: '1 か所だけ、さし色を置こう。迷ったら、おてつだいが目を引く所に置く。',
    tool: 'place',
    size: 'small',
    ink: 'accent',
  },
  scratch: {
    label: 'ひっかき',
    hint: 'かたまりのまわりに、線をひっかけよう。おてつだいが、線と輪を添える。',
    tool: 'scratch',
    size: 'small',
    ink: 'auto',
  },
} as const satisfies Record<Stage, StageGuide>;
