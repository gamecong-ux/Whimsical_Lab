/** 第16回の集計。node --experimental-strip-types scripts/move-stat.ts（ROUND=16 を付ける）→ A・B の残存世界数、狩り、死因、シード26の経過 */
import { jobsOf, load, type Result } from './starter.ts';
import { at, settled, sum } from './starter-stat.ts';
const T = [5000, 10000], SP = ['オオトラ', 'カケギツネ', 'ヒツジ'], both = (r: Result, t: number) => settled(r, 'オオトラ', t) && settled(r, 'カケギツネ', t);
for (const set of ['A', 'B']) {
  const R = jobsOf(set).map(load), flow = (n: string) => R.map((r) => at(r, n, 10000).flow), all = R[0].names;
  console.log(`\n== ${set}（${R.length}世界）出現数 ${[...new Set(R.map((r) => r.placed.join(',')))].join(' / ')}`);
  console.log('残存（5,000→10,000）', all.map((n) => `${n} ${T.map((t) => R.filter((r) => settled(r, n, t)).length).join('→')}`).join('、'), '／肉食2種', T.map((t) => R.filter((r) => both(r, t)).length).join('→'));
  for (const n of SP) {
    const F = flow(n), s = (k: 'births' | 'grown' | 'starved' | 'eaten' | 'aged' | 'unfed' | 'life' | 'walk') => sum(F.map((f) => f[k])), dead = s('starved') + s('eaten') + s('aged'), by: Record<string, number> = {}, prey: Record<string, number> = {};
    for (const f of F) for (const [k, v] of Object.entries(f.by)) by[k] = (by[k] ?? 0) + v;
    for (const m of all) { const v = sum(flow(m).map((f) => f.by[n] ?? 0)); if (v) prey[m] = v; }
    const top = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}${v}`).join(' ') || 'なし', pc = (v: number) => `${v}(${(v / dead * 100).toFixed(0)}%)`;
    console.log(`${n}：子${s('births')} 成体${s('grown')} 死亡${dead} 餓死${pc(s('starved'))} 食べられた${pc(s('eaten'))} 寿命${pc(s('aged'))} 食べずに餓死${s('unfed')} 1体の長さ${(s('life') / dead).toFixed(0)} 100歩あたり${(s('walk') / s('life') * 100).toFixed(0)}\n   食べた ${top(prey)}\n   食べられた ${top(by)}`);
  }
  console.log('シード26の体数', SP.map((n) => `${n} ${[0, 1000, 2000, 3000, 5000, 7000, 10000].map((t) => at(R[0], n, t).pop).join('/')}`).join('、'));
  console.log('シードごとの10,000の体数（オオトラ/カケギツネ/ヒツジ）', R.map((r) => `${r.job.seed}:${SP.map((n) => at(r, n, 10000).pop).join('/')}`).join(' '));
}
