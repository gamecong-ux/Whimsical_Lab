/**
 * 第14回。「はじまりの大地」の初期14種を、ゲームと同じ作り方の世界で点検する。
 *   npm run starter -- run 組の名前 …   docs/data/report-14-jobs.json の試行を並列に進める（JOBS=並列数、はじめは11）。終わった分は飛ばす
 *   npm run starter -- plain 組の名前 … 計測なしで同じ試行を進め、状態の要約が一致するかを確かめる
 * 変えるのは初期生物の形と動く条件だけ。群れの数・体数・場所の決め方・法則は、ゲームのまま。
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { Dna, MoveRule } from '../src/life/dna.ts';
import { FEATURES } from '../src/life/features.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { buildWorld, SHEEP, SHOWCASE_13 } from '../src/life/scenarios.ts';
import { DEFAULT_WEIGHTS, dnaOf } from '../src/life/score.ts';
import { place, stepWorld, type Life, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from './fingerprint.ts';

/** 第15回の試行は ROUND=15 で、別の場所に分ける */
export const ROUND = process.env.ROUND ?? '14', OUT = `survey-out/r${ROUND}`, JOBS_FILE = `docs/data/report-${ROUND}-jobs.json`, EACH = 100, FLOW = 500, MINE = '自作';
/** 形は draw の文字（行は / 区切り）。「@food」「@hungry」を付けると動く条件になる。例 { tiger: 'ffsff/bb^bh/^^^^^/.o.o.@food' } */
export type Swap = Record<string, string>;
export interface Job {
  seed: number; steps: number; swap: Swap;
  /** ヒツジの群れの数と、1群の体数。ほかの群れの後に置くので、ほかの種の置き場所は変わらない */
  sheep?: [number, number];
  /** 自作生物を放す：形、時刻、1か所の体数、場所の数 */
  mine?: { rows: string; at: number; each: number; places: number };
}
export const parse = (text: string): { cells: Dna['cells']; move?: MoveRule } => { const [rows, move] = text.split('@'); return { cells: draw(...rows.split('/')), ...(move ? { move: move as MoveRule } : {}) }; };
/** 名前・色は元のまま、形と動く条件だけを変える */
export const swapped = (swap: Swap) => (id: string): Dna => { const s = id === 'sheep' ? SHEEP : findSample(id); if (!swap[id]) return s; const { move: _m, ...rest } = s as Dna; void _m; return { ...rest, ...parse(swap[id]) }; };
export const keyOf = (j: Job): string => createHash('sha1').update(JSON.stringify([j.seed, j.steps, Object.entries(j.swap).sort(), j.mine ?? null, ...(j.sheep ? [j.sheep] : [])])).digest('hex').slice(0, 14);
export const start = (j: Job): LifeWorld => buildWorld(j.sheep ? { ...SHOWCASE_13, herds: [...SHOWCASE_13.herds, { id: 'sheep', groups: j.sheep[0], each: j.sheep[1], radius: 10 }] } : SHOWCASE_13, LIFE_DEFAULTS, j.seed, swapped(j.swap));

/** 自作を放す場所。同じ時点の世界で、草食なら食べられる植物、肉食なら草食が、いちばん多いところから選ぶ。互いに60マス以上離す */
export function spotsOf(w: LifeWorld, j: Job): { x: number; y: number }[] {
  const meat = j.mine!.rows.includes('f'), herb = ['コダニ', 'ハネムシ', 'ヨロイガメ'], food = w.list.filter((o) => (meat ? herb.includes(w.species[o.dna].name) : w.species[o.dna].body.rooted && o.kinds[0] > 0 && !o.kinds[2]));
  const grid: { x: number; y: number; n: number }[] = [];
  for (let y = 16; y <= w.height - 16; y += 8) for (let x = 16; x <= w.width - 16; x += 8) grid.push({ x, y, n: food.reduce((n, o) => n + ((o.x - x) ** 2 + (o.y - y) ** 2 <= 576 ? 1 : 0), 0) });
  const out: { x: number; y: number }[] = [];
  for (const c of grid.sort((a, b) => b.n - a.n)) if (out.length < j.mine!.places && out.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= 60)) out.push(c);
  return out;
}
/** 1種ぶんの、のべの数。子＝初期の個体から生まれた子孫すべて */
export interface Sum { births: number; /** 成体になった子 */ grown: number; starved: number; aged: number; eaten: number; /** 何も食べずに餓死した子 */ unfed: number; /** 成体になる前に死んだ子 */ young: number; sun: number; plant: number; meat: number; carrion: number; /** 個体×ステップ */ life: number; /** 進んだマス */ walk: number; /** 受けた攻撃のうち殻に当たった数・全部 */ shell: number; hits: number; by: Record<string, number> }
export interface Result {
  job: Job; names: string[]; placed: number[]; ms: number;
  /** 100ステップごと：体数、そのうち子孫、そのうち成体の子孫、D2のDNA量 */
  pop: number[][]; kids: number[][]; adults: number[][]; d2: number[][];
  /** 500ステップごとの、のべの数 */
  flow: Sum[][]; firstMeal: (number | null)[]; firstBirth: (number | null)[]; firstGrown: (number | null)[]; maxGen: number[]; prints: string[]; limited: number;
  mine?: { placed: number; fed: number; firstMeal: number | null };
}
export function run(j: Job): Result {
  const t0 = Date.now(), w = start(j), base = w.tick, now = () => w.tick - base;
  const N = w.species.length + (j.mine ? 1 : 0), zero = (): Sum => ({ births: 0, grown: 0, starved: 0, aged: 0, eaten: 0, unfed: 0, young: 0, sun: 0, plant: 0, meat: 0, carrion: 0, life: 0, walk: 0, shell: 0, hits: 0, by: {} }), sums = Array.from({ length: N }, zero);
  const fed = new Set<number>(), gen = new Map<number, number>(), none = () => Array.from({ length: N }, (): number | null => null), firstMeal = none(), firstBirth = none(), firstGrown = none(), maxGen = Array.from({ length: N }, () => 0), mineFed = new Set<number>();
  w.lab = {
    onBrood(kind, dna, parent, child) { if (kind !== 'independent') return; const g = (gen.get(parent) ?? 0) + 1, c = child as Life; gen.set(c.id, g); maxGen[dna] = Math.max(maxGen[dna], g); sums[dna].births++; firstBirth[dna] ??= now(); if (c.count === w.species[dna].body.n) { sums[dna].grown++; firstGrown[dna] ??= now(); grown.add(c.id); } },
    onGrown(o) { if (!o.parent || grown.has(o.id)) return; grown.add(o.id); sums[o.dna].grown++; firstGrown[o.dna] ??= now(); },
    onTake(o, source, _a, _d, got) { if (source === 'sun') return; sums[o.dna][source] += got; fed.add(o.id); firstMeal[o.dna] ??= now(); if (j.mine && !o.parent && w.species[o.dna].name === MINE) mineFed.add(o.id); },
    onDeath(o, cause, killer) { const s = sums[o.dna]; s[cause]++; s.life += w.tick - Math.max(base, o.born); if (killer >= 0) { const k = w.species[killer].name; s.by[k] = (s.by[k] ?? 0) + 1; } if (o.parent) { if (!grown.has(o.id)) s.young++; if (cause === 'starved' && !fed.has(o.id)) s.unfed++; } fed.delete(o.id); grown.delete(o.id); gen.delete(o.id); },
    onMove(o) { sums[o.dna].walk++; },
    onBite(_o, foe, shell) { sums[foe.dna].hits++; if (shell) sums[foe.dna].shell++; },
  };
  const grown = new Set<number>(), names = w.species.map((s) => s.name), placed = w.species.map((s) => s.placed);
  const pop: number[][] = [], kids: number[][] = [], adults: number[][] = [], d2: number[][] = [], flow: Sum[][] = [], prints: string[] = [];
  const sample = () => {
    pop.push(w.species.map((s) => s.pop));
    const k = w.species.map(() => 0), a = w.species.map(() => 0);
    for (const o of w.list) if (o.parent) { k[o.dna]++; if (o.count === w.species[o.dna].body.n) a[o.dna]++; }
    kids.push(k); adults.push(a);
    d2.push(w.species.map((s) => Math.round(dnaOf(s.tally, DEFAULT_WEIGHTS) * 10) / 10));
    if (now() % FLOW === 0) { const life = w.species.map(() => 0); for (const o of w.list) life[o.dna] += w.tick - Math.max(base, o.born); flow.push(w.species.map((s, i) => ({ ...sums[i], sun: Math.round(s.gained.sun), plant: Math.round(sums[i].plant), meat: Math.round(sums[i].meat), carrion: Math.round(sums[i].carrion), life: sums[i].life + life[i], by: { ...sums[i].by } }))); }
  };
  let mine: Result['mine'];
  const enter = () => { if (!j.mine || now() !== j.mine.at) return; const dna: Dna = { name: MINE, color: '#ffffff', mine: true, ...parse(j.mine.rows) }; let n = 0; for (const s of spotsOf(w, j)) n += place(w, dna, s.x, s.y, j.mine.each, 9); names.push(MINE); placed.push(n); mine = { placed: n, fed: 0, firstMeal: null }; };
  enter();
  sample();
  while (now() < j.steps) { stepWorld(w); enter(); if (now() % EACH === 0) sample(); if (now() % 1000 === 0) prints.push(fingerprint(w)); }
  if (mine) { mine.fed = mineFed.size; mine.firstMeal = firstMeal[names.length - 1]; }
  return { job: j, names, placed, ms: Date.now() - t0, pop, kids, adults, d2, flow, firstMeal, firstBirth, firstGrown, maxGen, prints, limited: w.limited, ...(mine ? { mine } : {}) };
}
const plain = (j: Job) => { const w = start(j), base = w.tick, out: string[] = []; for (let i = 1; i <= j.steps; i++) { stepWorld(w); if (j.mine?.at === w.tick - base) for (const s of spotsOf(w, j)) place(w, { name: MINE, color: '#ffffff', mine: true, ...parse(j.mine.rows) }, s.x, s.y, j.mine.each, 9); if (i % 1000 === 0) out.push(fingerprint(w)); } return out; };

export const allJobs = (): Record<string, Job[]> => JSON.parse(readFileSync(JOBS_FILE, 'utf8')) as Record<string, Job[]>;
export const jobsOf = (set: string): Job[] => allJobs()[set] ?? [];
export const fileOf = (j: Job) => `${OUT}/runs/${keyOf(j)}.json`;
export const load = (j: Job): Result => JSON.parse(readFileSync(fileOf(j), 'utf8')) as Result;
if (process.argv[1]?.endsWith('starter.ts')) {
  FEATURES.moves = true; // 第15回までの試行は、動く条件も比べている
  const [mode, ...rest] = process.argv.slice(2);
  mkdirSync(`${OUT}/runs`, { recursive: true });
  if (mode === 'one') { const j = JSON.parse(rest[0]) as Job, f = fileOf(j); writeFileSync(`${f}.tmp`, JSON.stringify(run(j))); renameSync(`${f}.tmp`, f); }
  else if (mode === 'plainone') { const j = JSON.parse(rest[0]) as Job, same = JSON.stringify(load(j).prints) === JSON.stringify(plain(j)); console.log(`${same ? '一致' : '不一致'} ${rest[0]}`); if (!same) process.exitCode = 1; }
  else if (mode === 'run' || mode === 'plain') {
    const t = Date.now(), seen = new Set<string>(), list = rest.flatMap(jobsOf).filter((j) => !seen.has(keyOf(j)) && seen.add(keyOf(j)) && (mode === 'plain' || !existsSync(fileOf(j)))).sort((a, b) => b.steps - a.steps);
    let next = 0, bad = 0;
    const work = async () => { while (next < list.length) { const j = list[next++], failed = await new Promise<number>((ok) => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/starter.ts', mode === 'run' ? 'one' : 'plainone', JSON.stringify(j)], { stdio: ['ignore', mode === 'run' ? 'ignore' : 'inherit', 'inherit'] }).on('close', (c) => ok(c ? 1 : 0))); bad += failed; } };
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 11) }, work));
    if (bad) process.exitCode = 1;
    console.log(`${rest.join('・')}：${list.length}件（失敗${bad}）${Math.round((Date.now() - t) / 1000)}秒`);
  } else console.log('使い方は、このファイルの先頭を見てください');
}
