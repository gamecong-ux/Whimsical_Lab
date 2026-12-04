import { describe, expect, it } from 'vitest';
import { clipHalfPlane, polygonArea, reflect } from './geom';

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe('page-fold geometry', () => {
  it('splits a square into two halves along a line', () => {
    const m = { x: 5, y: 5 };
    const n = { x: 1, y: 0 };
    expect(polygonArea(clipHalfPlane(square, m, n, 1))).toBeCloseTo(50);
    expect(polygonArea(clipHalfPlane(square, m, n, -1))).toBeCloseTo(50);
  });

  it('the two sides always add up to the whole page', () => {
    const m = { x: 3, y: 2 };
    const l = Math.hypot(1, 2);
    const n = { x: 1 / l, y: 2 / l };
    const a = polygonArea(clipHalfPlane(square, m, n, 1));
    const b = polygonArea(clipHalfPlane(square, m, n, -1));
    expect(a + b).toBeCloseTo(100);
  });

  it('a line outside the page keeps all or nothing', () => {
    expect(clipHalfPlane(square, { x: -5, y: 0 }, { x: 1, y: 0 }, 1)).toHaveLength(4);
    expect(clipHalfPlane(square, { x: -5, y: 0 }, { x: 1, y: 0 }, -1)).toHaveLength(0);
  });

  it('folding the grabbed corner lands it on the pointer', () => {
    const C = { x: 10, y: 10 };
    const P = { x: 4, y: 7 };
    const len = Math.hypot(P.x - C.x, P.y - C.y);
    const n = { x: (P.x - C.x) / len, y: (P.y - C.y) / len };
    const M = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
    const r = reflect(C, M, n);
    expect(r.x).toBeCloseTo(P.x);
    expect(r.y).toBeCloseTo(P.y);
  });
});
