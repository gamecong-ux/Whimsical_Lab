export interface Vec {
  x: number;
  y: number;
}

/**
 * Keeps the part of a convex polygon on one side of a line.
 * The line passes through m with normal n; side +1 keeps points where (p - m)·n >= 0, side -1 the rest.
 */
export function clipHalfPlane(poly: Vec[], m: Vec, n: Vec, side: 1 | -1): Vec[] {
  const out: Vec[] = [];
  const f = (p: Vec) => ((p.x - m.x) * n.x + (p.y - m.y) * n.y) * side;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

/** Mirror a point across the line through m with unit normal n. */
export function reflect(p: Vec, m: Vec, n: Vec): Vec {
  const d = (p.x - m.x) * n.x + (p.y - m.y) * n.y;
  return { x: p.x - 2 * d * n.x, y: p.y - 2 * d * n.y };
}

export function polygonArea(poly: Vec[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}
