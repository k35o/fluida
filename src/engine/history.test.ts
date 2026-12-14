import { describe, expect, it } from 'vite-plus/test';

import { commit, EMPTY_HISTORY, redo, undo, visibleStrokes } from './history';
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
    const history = commit(EMPTY_HISTORY, { kind: 'stroke', stroke: strokeA });

    expect(visibleStrokes(history)).toStrictEqual([strokeA]);
  });

  it('もどすと最後のひと筆が消え、やりなおすと戻る', () => {
    const drawn = commit(
      commit(EMPTY_HISTORY, { kind: 'stroke', stroke: strokeA }),
      {
        kind: 'stroke',
        stroke: strokeB,
      },
    );

    const undone = undo(drawn);
    expect(visibleStrokes(undone)).toStrictEqual([strokeA]);
    expect(visibleStrokes(redo(undone))).toStrictEqual([strokeA, strokeB]);
  });

  it('まっさらにした後は、それより前のひと筆が見えない', () => {
    const history = commit(
      commit(commit(EMPTY_HISTORY, { kind: 'stroke', stroke: strokeA }), {
        kind: 'clear',
      }),
      { kind: 'stroke', stroke: strokeB },
    );

    expect(visibleStrokes(history)).toStrictEqual([strokeB]);
  });

  it('まっさらにしたこともどせる', () => {
    const cleared = commit(
      commit(EMPTY_HISTORY, { kind: 'stroke', stroke: strokeA }),
      {
        kind: 'clear',
      },
    );

    expect(visibleStrokes(undo(cleared))).toStrictEqual([strokeA]);
  });

  it('新しく描くと、やりなおせる操作はなくなる', () => {
    const undone = undo(
      commit(EMPTY_HISTORY, { kind: 'stroke', stroke: strokeA }),
    );

    const history = commit(undone, { kind: 'stroke', stroke: strokeB });

    expect(history.undone).toStrictEqual([]);
  });

  it('もどす操作がなければ何も変わらない', () => {
    expect(undo(EMPTY_HISTORY)).toBe(EMPTY_HISTORY);
    expect(redo(EMPTY_HISTORY)).toBe(EMPTY_HISTORY);
  });
});
