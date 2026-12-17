import { describe, expect, it } from 'vite-plus/test';

import { SteadyHand } from './steady-hand';

describe('SteadyHand', () => {
  it('たるみの内の小さな動きでは、筆先は動かない', () => {
    const hand = new SteadyHand({ x: 0.5, y: 0.5 });

    expect(hand.follow({ x: 0.505, y: 0.5 })).toBeNull();
    expect(hand.follow({ x: 0.495, y: 0.504 })).toBeNull();
  });

  it('たるみを超えると、遅れて指を追う', () => {
    const hand = new SteadyHand({ x: 0.5, y: 0.5 });

    const brush = hand.follow({ x: 0.6, y: 0.5 });

    expect(brush?.x).toBeCloseTo(0.5368);
    expect(brush?.y).toBe(0.5);
  });

  it('指を離すと、筆先はたるみの分だけ手前まで追いつく', () => {
    const hand = new SteadyHand({ x: 0.5, y: 0.5 });
    hand.follow({ x: 0.6, y: 0.5 });

    const brush = hand.release();

    expect(brush.x).toBeCloseTo(0.592);
    expect(brush.y).toBe(0.5);
  });

  it('前後に震える指でも、筆先は進む向きにだけ動く', () => {
    const hand = new SteadyHand({ x: 0.1, y: 0.5 });
    const tips = [
      { x: 0.12, y: 0.506 },
      { x: 0.14, y: 0.494 },
      { x: 0.16, y: 0.506 },
      { x: 0.18, y: 0.494 },
    ]
      .map((point) => hand.follow(point))
      .filter((tip) => tip !== null);

    const ys = tips.map((tip) => tip.y);
    const xs = tips.map((tip) => tip.x);
    expect(tips).toHaveLength(4);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.004);
    expect(xs).toStrictEqual(xs.toSorted((a, b) => a - b));
  });
});
