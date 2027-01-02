/** 第14回：同じ48シードで、2つの構成の「定着した世界の数」を組で比べる。node --experimental-strip-types scripts/starter-pair.ts A C */
import { jobsOf, load, type Result } from './starter.ts';
import { avg, at, MEAT, popOf, richness, settled, topShare } from './starter-stat.ts';
import { NORMAL } from './starter-plan.ts';
const SETS: Record<string, string[]> = { A: ['zA', 'yA'], C: ['zC', 'yC'], E: ['xE'], A4: ['wA'], C4: ['wC'], E4: ['wE'], A72: ['zA', 'yA', 'wA'], C72: ['zC', 'yC', 'wC'], E72: ['xE', 'wE'] };
export const pairSet = (k: string): Result[] => SETS[k].flatMap(jobsOf).filter((j) => j.seed !== NORMAL).map(load);
if (process.argv[1]?.endsWith('starter-pair.ts')) {
  const [a, b] = process.argv.slice(2), A = pairSet(a), B = pairSet(b), T = [5000, 10000, 30000];
  if (A.some((r, i) => r.job.seed !== B[i].job.seed)) throw new Error('シードがそろっていません');
  const line = (n: string, f: (r: Result, t: number) => boolean) => console.log(n.padEnd(12, '　'), ...T.map((t) => { let up = 0, down = 0, x = 0, y = 0; A.forEach((r, i) => { const p = f(r, t), q = f(B[i], t); x += +p; y += +q; if (p !== q) { if (q) up++; else down++; } }); return `${x}→${y}（＋${up}−${down}）`.padEnd(16); }));
  console.log(`${a}→${b}、${A.length}世界`);
  line('両方の純肉食', (r, t) => MEAT.every((n) => settled(r, n, t))); line('肉食が残る', (r, t) => popOf(r, MEAT, t) > 0);
  for (const n of A[0].names) line(n, (r, t) => settled(r, n, t));
  for (const [k, v] of [[a, A], [b, B]] as const) console.log(k, '種数', T.map((t) => avg(v.map((r) => richness(r, t))).toFixed(1)).join('/'), '首位', T.map((t) => avg(v.map((r) => topShare(r, t).share)).toFixed(1)).join('/'), '首位40%超', T.map((t) => v.filter((r) => topShare(r, t).share > 40).length).join('/'), 'ヨロイガメD2', T.map((t) => avg(v.map((r) => at(r, 'ヨロイガメ', t).share)).toFixed(1)).join('/'));
}
