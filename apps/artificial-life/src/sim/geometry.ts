/** 向き：0=上 1=右 2=下 3=左（y は下向きが正）。回転は時計回り90度単位。 */
export type Dir = 0 | 1 | 2 | 3;

export const DIRS: readonly Dir[] = [0, 1, 2, 3];

export interface Vec {
  x: number;
  y: number;
}

export const DIR_VEC: readonly Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export function turn(dir: Dir, quarter: number): Dir {
  return ((dir + quarter + 4) % 4) as Dir;
}

export function rotate(x: number, y: number, rot: Dir): Vec {
  switch (rot) {
    case 0:
      return { x, y };
    case 1:
      return { x: -y, y: x };
    case 2:
      return { x: -x, y: -y };
    case 3:
      return { x: y, y: -x };
  }
}

/**
 * 上下左右でつながった最大のまとまりを返す。
 * 同じ大きさなら、いちばん小さい座標（y、次に x の順）を含むまとまりを選ぶ。
 */
export function largestComponent<T extends Vec>(cells: readonly T[]): T[] {
  const sorted = [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
  const byPos = new Map(sorted.map((c) => [`${c.x},${c.y}`, c]));
  const seen = new Set<T>();
  let best: T[] = [];
  for (const start of sorted) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [start];
    for (let i = 0; i < group.length; i++) {
      for (const d of DIR_VEC) {
        const next = byPos.get(`${group[i].x + d.x},${group[i].y + d.y}`);
        if (next && !seen.has(next)) {
          seen.add(next);
          group.push(next);
        }
      }
    }
    if (group.length > best.length) best = group;
  }
  return best;
}
