import type { Stroke } from './stroke';

/**
 * 絵を変える操作。draw はひと筆を描き足し、replace は絵をまるごと置き換える。
 * まっさらにするのは、空の絵への置き換え。
 */
export type Operation =
  | { kind: 'draw'; stroke: Stroke }
  | { kind: 'replace'; strokes: readonly Stroke[] };

/** base は開いたときの絵で、もどしてもこれより前には戻らない */
export type History = {
  readonly base: readonly Stroke[];
  readonly done: readonly Operation[];
  readonly undone: readonly Operation[];
};

export const EMPTY_HISTORY: History = openHistory([]);

/** strokes の絵から始まる履歴 */
export function openHistory(strokes: readonly Stroke[]): History {
  return { base: strokes, done: [], undone: [] };
}

export function commit(history: History, operation: Operation): History {
  return { ...history, done: [...history.done, operation], undone: [] };
}

export function undo(history: History): History {
  const last = history.done.at(-1);
  if (last === undefined) return history;
  return {
    ...history,
    done: history.done.slice(0, -1),
    undone: [...history.undone, last],
  };
}

export function redo(history: History): History {
  const next = history.undone.at(-1);
  if (next === undefined) return history;
  return {
    ...history,
    done: [...history.done, next],
    undone: history.undone.slice(0, -1),
  };
}

export function visibleStrokes(history: History): Stroke[] {
  const strokes = [...history.base];
  for (const operation of history.done) {
    switch (operation.kind) {
      case 'draw': {
        strokes.push(operation.stroke);
        break;
      }
      case 'replace': {
        strokes.splice(0, strokes.length, ...operation.strokes);
        break;
      }
      default: {
        const unexpected: never = operation;
        throw new Error(`未対応の操作: ${JSON.stringify(unexpected)}`);
      }
    }
  }
  return strokes;
}
