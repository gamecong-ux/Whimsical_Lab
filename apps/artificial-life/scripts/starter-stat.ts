/** 第14回の試行の集計。node --experimental-strip-types scripts/starter-stat.ts 組 … で、組ごと・構成ごとの成績を見る（AT=時刻の一覧、ONLY=種名、WIDE=1で死因も） */
import { existsSync } from 'node:fs';
import { EACH, fileOf, FLOW, jobsOf, keyOf, load, type Job, type Result } from './starter.ts';

export const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0), avg = (v: readonly number[]) => (v.length ? sum(v) / v.length : NaN);
export const med = (v: readonly number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
export const HERB = ['コダニ', 'ハネムシ', 'ヨロイガメ'], MEAT = ['カケギツネ', 'オオトラ'], ROTTER = ['シデムシ', 'センチコガネ', 'ツキヨタケ'];
/** 時刻 t での1種の様子 */
export function at(r: Result, name: string, t: number) {
  const i = r.names.indexOf(name), k = Math.min(r.pop.length - 1, t / EACH), f = r.flow[Math.min(r.flow.length - 1, Math.floor(t / FLOW))][i], all = sum(r.d2[k]);
  return { pop: r.pop[k][i] ?? 0, kids: r.kids[k][i] ?? 0, adults: r.adults[k][i] ?? 0, share: all ? (r.d2[k][i] ?? 0) / all * 100 : 0, flow: f };
}
export const popOf = (r: Result, names: string[], t: number) => sum(names.map((n) => at(r, n, t).pop));
/** 続いている＝子孫の成体が残っている */
export const settled = (r: Result, name: string, t: number) => at(r, name, t).adults > 0;
/** 絶滅した時刻（100刻み）。残っていれば null */
export const goneAt = (r: Result, name: string) => { const i = r.names.indexOf(name), k = r.pop.findIndex((p, j) => j > 0 && p[i] === 0); return k < 0 ? null : k * EACH; };
/** 草食の合計が0になったことがあるか */
export const herbGone = (r: Result, t: number) => r.pop.slice(0, t / EACH + 1).some((p) => HERB.every((n) => !p[r.names.indexOf(n)]));
export const richness = (r: Result, t: number) => r.pop[Math.min(r.pop.length - 1, t / EACH)].filter(Boolean).length;
export const topShare = (r: Result, t: number) => { const d = r.d2[Math.min(r.d2.length - 1, t / EACH)], k = d.indexOf(Math.max(...d)); return { name: r.names[k], share: d[k] / sum(d) * 100 }; };
export const label = (j: Job) => (Object.entries(j.swap).sort().map(([k, v]) => `${k}=${v}`).join(' ') || '変更前') + (j.sheep ? '｜ヒツジ' : '');
export function groups(sets: string[]): Map<string, Result[]> {
  const g = new Map<string, Result[]>(), seen = new Set<string>();
  for (const j of sets.flatMap(jobsOf)) { if (seen.has(keyOf(j)) || !existsSync(fileOf(j))) continue; seen.add(keyOf(j)); const k = `${label(j)}${j.mine ? `｜自作 ${j.mine.rows}` : ''}`; g.set(k, [...(g.get(k) ?? []), load(j)]); }
  return g;
}
if (process.argv[1]?.endsWith('starter-stat.ts')) {
  const times = (process.env.AT ?? '5000,10000,30000').split(',').map(Number), f = (v: number, d = 0) => v.toFixed(d);
  for (const [k, rs] of groups(process.argv.slice(2))) {
    const end = rs[0].job.steps, ts = times.filter((t) => t <= end), names = rs[0].names.filter((n) => !process.env.ONLY || process.env.ONLY.split(',').includes(n));
    console.log(`\n■ ${k}（${rs.length}世界） 両肉食 ${ts.map((t) => rs.filter((r) => MEAT.every((n) => settled(r, n, t))).length).join('/')}  草食全滅 ${ts.map((t) => rs.filter((r) => herbGone(r, t)).length).join('/')}  種数 ${ts.map((t) => f(avg(rs.map((r) => richness(r, t))), 1)).join('/')}  首位 ${ts.map((t) => f(avg(rs.map((r) => topShare(r, t).share)))).join('/')}%（最大${f(Math.max(...rs.map((r) => topShare(r, end).share)))}%）`);
    for (const n of names) {
      const F = rs.map((r) => at(r, n, 10000).flow), s = (q: 'births' | 'grown' | 'starved' | 'eaten' | 'aged' | 'unfed' | 'young' | 'life' | 'walk' | 'hits' | 'shell' | 'plant' | 'meat' | 'carrion' | 'sun') => sum(F.map((x) => x[q])), dead = s('starved') + s('eaten') + s('aged'), by: Record<string, number> = {};
      for (const x of F) for (const [a, b] of Object.entries(x.by)) by[a] = (by[a] ?? 0) + b;
      const got = s('sun') + s('plant') + s('meat') + s('carrion');
      console.log(n.padEnd(7, '　'), `定着 ${ts.map((t) => rs.filter((r) => settled(r, n, t)).length).join('/')}`.padEnd(13), `体数 ${ts.map((t) => f(avg(rs.map((r) => at(r, n, t).pop)))).join('/')}`.padEnd(19), `D2 ${ts.map((t) => f(avg(rs.map((r) => at(r, n, t).share)), 1)).join('/')}`.padEnd(20), `〜1万: 子${f(s('births') / rs.length)} 成体${f(s('grown') / rs.length)}(${f(s('grown') / Math.max(1, s('births')) * 100)}%)`.padEnd(26), ...(process.env.WIDE ? [`餓${f(s('starved') / dead * 100)} 食${f(s('eaten') / dead * 100)} 寿${f(s('aged') / dead * 100)}% 初食前餓死${f(s('unfed') / Math.max(1, s('births')) * 100)}%`, `収入 光${f(s('sun') / got * 100)} 草${f(s('plant') / got * 100)} 肉${f(s('meat') / got * 100)} 骸${f(s('carrion') / got * 100)}`, `歩${f(s('walk') / s('life') * 100, 1)}/100 殻受け${s('shell')}/${s('hits')}`, `敵 ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a, b]) => `${a}${b}`).join(' ')}`] : []));
    }
  }
}
