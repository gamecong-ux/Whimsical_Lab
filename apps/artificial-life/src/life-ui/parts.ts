import { CELLS, indexOfKind } from '../life/cells.ts';
import type { DnaCell } from '../life/dna.ts';
import type { DeathCause, LifeWorld, Source, Species } from '../life/world.ts';
import { h } from '../ui/dom.ts';
import { drawMark, LINE_IN, LINE_OUT, type Paint } from './view.ts';

/** DNAの形を小さく描く。strong を渡すと、その番号の細胞だけをはっきり描く。 */
export function portrait(cells: readonly DnaCell[], color: string, size: number, paint: Paint, marks = false, strong?: readonly number[]): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1), c = h('canvas', { width: size * dpr, height: size * dpr });
  c.style.width = c.style.height = `${size}px`;
  if (!cells.length) return c;
  const xs = cells.map((v) => v.x), ys = cells.map((v) => v.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0 + 1, t = Math.max(...ys) - y0 + 1, k = Math.min(size * (size < 30 ? 1 : 0.2), size / (Math.max(w, t) + 0.6)) * dpr;
  const g = c.getContext('2d')!;
  g.setTransform(k, 0, 0, k, (size * dpr - w * k) / 2, (size * dpr - t * k) / 2);
  const half = paint === 'cell' ? LINE_IN : 0.45;
  if (paint === 'cell') { g.fillStyle = color; for (const i of strong ?? cells.keys()) g.fillRect(cells[i].x - x0 + 0.5 - LINE_OUT, cells[i].y - y0 + 0.5 - LINE_OUT, LINE_OUT * 2, LINE_OUT * 2); }
  for (const [i, v] of cells.entries()) {
    const kind = indexOfKind(v.kind);
    g.globalAlpha = !strong || strong.includes(i) ? 1 : 0.2;
    g.fillStyle = paint === 'dna' ? color : CELLS[kind].color;
    g.fillRect(v.x - x0 + 0.5 - half, v.y - y0 + 0.5 - half, half * 2, half * 2);
    if (marks) drawMark(g, kind, v.x - x0 + 0.5, v.y - y0 + 0.5, v.dir);
  }
  return c;
}

/** 折れ線。最大値を上端に合わせる。 */
export function spark(values: readonly number[], color: string, width: number, height: number, fill = false, title = ''): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1), c = h('canvas', { width: width * dpr, height: height * dpr }), g = c.getContext('2d')!;
  c.style.width = `${width}px`;
  c.style.height = `${height}px`;
  c.title = title;
  if (values.length < 2) return c;
  const max = Math.max(...values) || 1, n = values.length, every = Math.max(1, Math.floor(n / width));
  g.scale(dpr, dpr);
  g.beginPath();
  for (let i = 0; i < n; i += every) g.lineTo(i / (n - 1) * width, height - 1.5 - values[i] / max * (height - 3));
  g.lineTo(width, height - 1.5 - values[n - 1] / max * (height - 3));
  g.strokeStyle = color;
  g.lineWidth = 1.4;
  g.lineJoin = 'round';
  g.stroke();
  if (fill) { g.lineTo(width, height); g.lineTo(0, height); g.globalAlpha = 0.14; g.fillStyle = color; g.fill(); }
  return c;
}

export const CAUSE: Record<DeathCause, string> = { eaten: '食べられた', starved: '餓死', aged: '寿命' };
export const SOURCE: Record<Source, string> = { sun: '光', plant: '植物', meat: '動物', carrion: '死骸' };
export const top = (m: Map<number, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

/** DNA量の表示。丸めるのは、ここだけ */
export const amount = (v: number): string => v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2);
export const percent = (v: number): string => (v > 0 && v < 0.1 ? '0.1%未満' : `${v.toFixed(1)}%`);

/** 記録した数だけから、いまの様子を1〜2文で言う。原因を決めつけず、事実として書く。 */
export function story(w: LifeWorld, s: Species): string {
  const dead = s.deaths.eaten + s.deaths.starved + s.deaths.aged;
  const parts: string[] = [];
  if (!s.pop) parts.push(s.eggs ? `今は卵だけが${s.eggs}個残っている。` : `${s.lastTick}ステップで絶滅した。`);
  if (dead) {
    const [cause, n] = (Object.entries(s.deaths) as [DeathCause, number][]).sort((a, b) => b[1] - a[1])[0];
    parts.push(`死因の${Math.round(n / dead * 100)}%は${cause === 'eaten' ? '食べられたこと' : cause === 'starved' ? '餓死' : '寿命'}。`);
    const killer = cause === 'eaten' ? top(s.killers, 1)[0] : undefined;
    if (killer) parts.push(`いちばんの天敵は${w.species[killer[0]].name}。`);
    if (cause === 'starved') {
      const got = Object.values(s.gained).reduce((a, b) => a + b, 0) / Math.max(1, s.births + s.placed);
      parts.push(`1体が一生に得たのは平均${got.toFixed(0)}。`);
    }
  }
  if (!s.births && s.brood.laid + s.brood.conceived) parts.push('まだ1体も、かえって（生まれて）いない。');
  else if (!s.births && s.placed && w.tick - s.firstTick > 100) parts.push('まだ1体も子を産んでいない。');
  else if (s.placed) parts.push(`投入${s.placed}体から、のべ${s.births}体が生まれた。`);
  return parts.join('');
}
