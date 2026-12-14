import type { Stroke } from './stroke';

export type Operation = { kind: 'stroke'; stroke: Stroke } | { kind: 'clear' };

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
      case 'stroke': {
        strokes.push(operation.stroke);
        break;
      }
      case 'clear': {
        strokes.length = 0;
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
