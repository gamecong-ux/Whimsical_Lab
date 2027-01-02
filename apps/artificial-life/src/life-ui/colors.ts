/** これより近い色は、世界の中で見分けにくいので「同じ色」とみなす（赤・緑・青の差の合成。0〜約441） */
export const SAME_COLOR = 30;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const gap = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
export const sameColor = (a: string, b: string): boolean => gap(a, b) < SAME_COLOR;

const CHOICES = ['#ffffff', '#4dd2ff', '#ff9ad5', '#c6ff4d', '#ff7a00', '#3d7bff', '#d14dff', '#00ffb3', '#ff2e2e', '#b38cff', '#8c6b3f', '#ffd9b3', '#7a8f00', '#8fa3b8', '#00a3a3', '#a32e5c'];
/** 使われている色から、いちばん離れた色を選ぶ。 */
export function freeColor(used: readonly string[]): string {
  const room = (c: string) => Math.min(Infinity, ...used.map((u) => gap(c, u)));
  return CHOICES.reduce((best, c) => (room(c) > room(best) ? c : best));
}
