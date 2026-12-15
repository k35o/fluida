import { describe, expect, it } from 'vite-plus/test';

import {
  commit,
  EMPTY_HISTORY,
  openHistory,
  redo,
  undo,
  visibleStrokes,
} from './history';
import type { Stroke } from './stroke';

const strokeA: Stroke = {
  tool: 'place',
  size: 'medium',
  color: '#0f3a64',
  seed: 1,
  points: [{ x: 0.25, y: 0.25 }],
};
const strokeB: Stroke = {
  tool: 'knife',
  size: 'large',
  seed: 2,
  points: [
    { x: 0.5, y: 0.5 },
    { x: 0.75, y: 0.5 },
  ],
};

describe('history', () => {
  it('描いたひと筆が絵に残る', () => {
    const history = commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA });

    expect(visibleStrokes(history)).toStrictEqual([strokeA]);
  });

  it('もどすと最後のひと筆が消え、やりなおすと戻る', () => {
    const drawn = commit(
      commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA }),
      { kind: 'draw', stroke: strokeB },
    );

    const undone = undo(drawn);
    expect(visibleStrokes(undone)).toStrictEqual([strokeA]);
    expect(visibleStrokes(redo(undone))).toStrictEqual([strokeA, strokeB]);
  });

  it('まっさらにした後は、それより前のひと筆が見えない', () => {
    const history = commit(
      commit(commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA }), {
        kind: 'replace',
        strokes: [],
      }),
      { kind: 'draw', stroke: strokeB },
    );

    expect(visibleStrokes(history)).toStrictEqual([strokeB]);
  });

  it('まっさらにしたこともどせる', () => {
    const cleared = commit(
      commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA }),
      { kind: 'replace', strokes: [] },
    );

    expect(visibleStrokes(undo(cleared))).toStrictEqual([strokeA]);
  });

  it('置き換えた後は、置き換えた絵の上に描き足せる', () => {
    const history = commit(
      commit(commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA }), {
        kind: 'replace',
        strokes: [strokeB],
      }),
      { kind: 'draw', stroke: strokeA },
    );

    expect(visibleStrokes(history)).toStrictEqual([strokeB, strokeA]);
  });

  it('新しく描くと、やりなおせる操作はなくなる', () => {
    const undone = undo(
      commit(EMPTY_HISTORY, { kind: 'draw', stroke: strokeA }),
    );

    const history = commit(undone, { kind: 'draw', stroke: strokeB });

    expect(history.undone).toStrictEqual([]);
  });

  it('もどす操作がなければ何も変わらない', () => {
    expect(undo(EMPTY_HISTORY)).toBe(EMPTY_HISTORY);
    expect(redo(EMPTY_HISTORY)).toBe(EMPTY_HISTORY);
  });

  it('開いた絵はもどしても消えず、その上に描いたひと筆だけが戻る', () => {
    const opened = openHistory([strokeA]);
    const drawn = commit(opened, { kind: 'draw', stroke: strokeB });

    expect(visibleStrokes(undo(opened))).toStrictEqual([strokeA]);
    expect(visibleStrokes(undo(drawn))).toStrictEqual([strokeA]);
  });
});
