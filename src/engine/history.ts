import type { Stroke } from './stroke';

/**
 * 絵を変える操作。draw はひと筆を描き足し、replace は絵をまるごと置き換える。
 * まっさらにするのは、空の絵への置き換え。
 */
export type Operation =
  | { kind: 'draw'; stroke: Stroke }
  | { kind: 'replace'; strokes: readonly Stroke[] };

export type History = {
  readonly done: readonly Operation[];
  readonly undone: readonly Operation[];
};

export const EMPTY_HISTORY: History = { done: [], undone: [] };

export function commit(history: History, operation: Operation): History {
  return { done: [...history.done, operation], undone: [] };
}

export function undo(history: History): History {
  const last = history.done.at(-1);
  if (last === undefined) return history;
  return {
    done: history.done.slice(0, -1),
    undone: [...history.undone, last],
  };
}

export function redo(history: History): History {
  const next = history.undone.at(-1);
  if (next === undefined) return history;
  return {
    done: [...history.done, next],
    undone: history.undone.slice(0, -1),
  };
}

export function visibleStrokes(history: History): Stroke[] {
  const strokes: Stroke[] = [];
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
