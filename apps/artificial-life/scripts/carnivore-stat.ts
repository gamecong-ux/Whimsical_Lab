/** 第13回の試行から、1種ぶんの成績を出す。node --experimental-strip-types scripts/carnivore-stat.ts 組の名前 … で順位を見る */
import { existsSync } from 'node:fs';
import { EACH, fileOf, HERBS, jobsOf, keyOf, load, NAME, type Job, type Person, type Result } from './carnivore.ts';
import { bandOf, size } from './carnivore-pool.ts';

export const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0), avg = (v: readonly number[]) => (v.length ? sum(v) / v.length : NaN);
export const quant = (v: readonly number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
export const med = (v: readonly number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
export interface Stat {
  seed: number; n0: number; pop8: number; pop: number; max: number; gone: number | null; share8: number; share: number; /** 最後の5,000ステップに、生まれた子と、大人になった子孫 */ born: number; grown: number; dead: number; turn: boolean; gen: number;
  /** 子のうち、生まれてから win ステップ以上観察できた数と、その間に大人になった数・500ステップ生きた数 */ kids: number; kidsUp: number; kids500: number; kidsAll: number; growTime: number[];
  live: number; carrion: number; unfed: number; starved: number; eaten: number; trap: number; aged: number; deaths: number; /** 個体×ステップ */ life: number; births: number; low: number; meals: number; gaps: number[]; lives: number;
  herb: number[]; near: (number | null)[]; others: Record<string, number>;
}
export const WIN = 2000;
export function stat(r: Result, name: string): Stat {
  const at = r.names.indexOf(name), t = r.targets.indexOf(name), T = r.job.steps, v = r.people.filter((p) => p[0] === t), dead = v.filter((p) => p[4] >= 0), pops = r.pop.map((p) => p[at]), share = r.d2.map((d) => (sum(d) ? d[at] / sum(d) * 100 : 0)), late = (x: number) => x > T - 5000 && x > 0, tail = Math.round(2000 / EACH), win = Math.min(WIN, T / 5), kid = v.filter((p) => p[1] > 0), full = kid.filter((p) => p[2] <= T - win), old = (p: Person) => (p[4] < 0 ? T : p[4]) - p[2], cause = (c: string) => dead.filter((p) => p[5] === c).length;
  const i8 = Math.min(pops.length - 1, 80), born = kid.filter((p) => late(p[2])).length, grown = kid.filter((p) => late(p[3])).length, left = v.length - dead.length;
  return { seed: r.job.seed, n0: pops[0], pop8: pops[i8], pop: pops[pops.length - 1], max: Math.max(...pops), gone: left ? null : v.length ? Math.max(...v.map((p) => p[4])) : 0, share8: share[i8], share: avg(share.slice(-tail)), born, grown, dead: dead.filter((p) => late(p[4])).length, turn: left > 0 && born > 0 && grown > 0, gen: Math.max(0, ...v.map((p) => p[1])),
    kids: full.length, kidsUp: full.filter((p) => p[3] >= 0 && p[3] - p[2] <= win).length, kids500: full.filter((p) => old(p) > 500).length, kidsAll: kid.length, growTime: full.filter((p) => p[3] >= 0 && p[3] - p[2] <= win).map((p) => p[3] - p[2]),
    live: sum(v.map((p) => p[7])), carrion: sum(v.map((p) => p[8])), unfed: dead.filter((p) => p[5] === 'starved' && p[10] < 0).length, starved: cause('starved'), eaten: cause('eaten'), trap: dead.filter((p) => p[6] === 'ハエトリ').length, aged: cause('aged'), deaths: dead.length, life: sum(v.map(old)), births: kid.length, low: sum(v.map((p) => p[12])), meals: sum(v.map((p) => p[9])), gaps: t < 0 ? [] : r.gaps[t], lives: v.length,
    herb: r.pop.map((p) => sum(HERBS.map((h) => p[r.names.indexOf(h)]))), near: t < 0 ? [] : r.near.map((n) => n[t]), others: Object.fromEntries(r.names.map((n, i) => [n, r.pop[r.pop.length - 1][i]])) };
}
export const gapMed = (v: Stat[]) => { const h = Array.from({ length: 201 }, (_, i) => sum(v.map((s) => s.gaps[i] ?? 0))), all = sum(h); let c = 0; for (let i = 0; i < h.length; i++) { c += h[i]; if (c >= all / 2) return i; } return NaN; };
export interface Row { rows: string; move: string; stats: Stat[]; score: number }
/** 一次・二次の順位。最後の5,000に世代交代した世界の割合を先に、次に、終盤のD2占有率の相乗平均（0.1を足す）で並べる */
export const score = (v: Stat[]) => v.filter((s) => s.turn).length / v.length * 100 + Math.exp(avg(v.map((s) => Math.log(s.share + 0.1))));
export function rank(jobs: Job[], name = NAME): Row[] {
  const g = new Map<string, Row>();
  for (const j of jobs) { if (!existsSync(fileOf(j))) continue; const k = `${j.rows ?? '元のまま'}|${j.move ?? '常時'}|${j.count ?? ''}`, row = g.get(k) ?? { rows: j.rows ?? name, move: j.move ?? 'always', stats: [], score: 0 }; row.stats.push(stat(load(j), j.rows ? NAME : name)); g.set(k, row); }
  for (const r of g.values()) r.score = score(r.stats);
  return [...g.values()].sort((a, b) => b.score - a.score);
}
if (process.argv[1]?.endsWith('carnivore-stat.ts')) {
  const seen = new Set<string>(), jobs = process.argv.slice(2).flatMap(jobsOf).filter((j) => !seen.has(keyOf(j)) && seen.add(keyOf(j)));
  const show = (r: Row) => [r.rows.padEnd(30), r.move.padEnd(6), `生存${r.stats.filter((s) => s.pop > 0).length}/${r.stats.length}`, `交代${r.stats.filter((s) => s.turn).length}`, `体数${r.stats.map((s) => s.pop).join(',')}`.padEnd(26), `D2 ${r.stats.map((s) => s.share.toFixed(1)).join(',')}`.padEnd(26), `成体${(sum(r.stats.map((s) => s.kidsUp)) / Math.max(1, sum(r.stats.map((s) => s.kids))) * 100).toFixed(0)}%`, `子${sum(r.stats.map((s) => s.births))}`, r.score.toFixed(1)].join(' ');
  const base = jobs.filter((j) => !j.rows);
  for (const n of ['カケギツネ', 'オオトラ']) for (const r of rank(base, n)) console.log('元', show(r));
  const all = rank(jobs.filter((j) => j.rows)), top = Number(process.env.TOP ?? 15);
  for (const b of ['小', '中', '大']) { const v = all.filter((r) => bandOf(size(r.rows)) === b); console.log(`--- ${b} ${v.length}案、生存なし${v.filter((r) => r.stats.every((s) => !s.pop)).length}`); for (const r of v.slice(0, top)) console.log(show(r)); }
}
