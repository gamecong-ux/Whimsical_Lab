/**
 * 第13回の調査。純肉食の設計探索（A）、世界の広さ（B）、ハエトリの有無（C）。
 *   npm run carnivore -- run 組の名前 …   survey-out/r13/jobs/組.json の試行を並列に進める（JOBS=並列数、はじめは11）。終わった分は飛ばす
 *   npm run carnivore -- plain 組の名前 … 計測なしで同じ試行を進め、状態の要約が一致するかを確かめる
 * 組の一覧は docs/data/report-13-jobs.json（作り方は scripts/carnivore-plan.ts）。ゲームの法則・配置・画面は変えず、時刻0の置きかえと広さの変更は、このファイルの中だけで行う。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { Dna, MoveRule } from '../src/life/dna.ts';
import { FEATURES } from '../src/life/features.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { OLD_SHOWCASE, SHOWCASE_13, type Herd } from '../src/life/scenarios.ts';
import { DEFAULT_WEIGHTS, dnaOf } from '../src/life/score.ts';
import { bodyCost, createWorld, place, stepWorld, type Life, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from './fingerprint.ts';

export const OUT = 'survey-out/r13', NAME = '候補', HERBS = ['コダニ', 'ハネムシ', 'ヨロイガメ'], EACH = 100;
/** 広さを比べる区画。どの広さの世界も、ちょうど割り切れる */
export const ZONE = { w: 180, h: 112 };
export interface Job {
  seed: number; steps: number;
  /** 候補の形（draw の文字。行は / で区切る）と、置きかえる枠。省くと、元の世界のまま */
  rows?: string; slot?: 'fox' | 'tiger'; move?: MoveRule;
  /** 置く体数。省くと、元の体数のまま。多い分は群れの順にくり返して足し、少ない分は群れから均等に抜く */
  count?: number;
  /** 14 なら、第13回のときの「はじまりの大地」（14種） */
  world?: 11 | 14;
  noTrap?: boolean;
  /** 一辺の倍率。1.5なら面積と初期の数が2.25倍 */
  scale?: number;
  near?: boolean;
  /** 枠を置きかえず、画面から放すのと同じように足す。[1か所の体数, 場所の数]。場所は、そのとき草食が最も多いところから、互いに60マス以上離して選ぶ */
  drop?: [number, number];
}
export const keyOf = (j: Job): string => createHash('sha1').update(JSON.stringify([j.seed, j.steps, j.rows ?? '', j.slot ?? '', j.move ?? 'always', j.count ?? 0, j.world ?? 11, !!j.noTrap, j.scale ?? 1, ...(j.drop ? [j.drop] : [])])).digest('hex').slice(0, 14);

/** 群れの数を面積に合わせて増やす。端数は、小さな群れ1つで埋める。1群れの体数と散らばりは変えない。 */
export function spread(herds: readonly Herd[], area: number): Herd[] {
  return herds.flatMap((h) => { const all = Math.round(h.groups * h.each * area), groups = Math.floor(all / h.each), rest = all - groups * h.each; return [{ ...h, groups }, ...(rest ? [{ ...h, groups: 1, each: rest }] : [])]; });
}
/** buildWorld と同じ手順。広さの上限だけを外す（倍率1なら buildWorld と同じ状態になる。tests/carnivore.test.ts で確かめる） */
export function build(j: Job): LifeWorld {
  const sc = j.world === 14 ? SHOWCASE_13 : OLD_SHOWCASE, s = j.scale ?? 1, p = { ...LIFE_DEFAULTS, width: 360 * s, height: 224 * s, maxLives: s === 1 ? LIFE_DEFAULTS.maxLives : 400_000 }, w = createWorld(p, j.seed);
  const put = (herds: readonly Herd[]) => { for (const h of spread(herds, s * s)) for (let g = 0; g < h.groups; g++) place(w, findSample(h.id), 12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24), h.each, h.radius); };
  put(sc.lead!.herds);
  for (let i = 0; i < sc.lead!.steps; i++) stepWorld(w);
  put(sc.herds);
  w.events.length = 0;
  return w;
}
/** 時刻0の個体を、なかったことにする。死骸・死亡の記録・乱数の消費を残さない。番号も空けたままにし、ほかの個体の順番をずらさない。 */
export function erase(w: LifeWorld, name: string): Life[] {
  const sp = w.species.find((s) => s.name === name)!, gone = w.list.filter((o) => o.dna === sp.id), b = sp.body;
  for (const o of gone) {
    const grid = b.rooted ? w.ground : w.surface;
    for (let i = 0; i < b.n; i++) if (o.hp[i]) grid[(o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i]] = 0;
    w.slots[o.slot] = null;
    w.ledger.placed -= o.energy + bodyCost(b, o.hp);
  }
  w.list = w.list.filter((o) => o.dna !== sp.id);
  Object.assign(sp, { pop: 0, mass: 0, peak: 0, placed: 0, tally: sp.tally.map(() => 0) });
  return gone;
}
const stateOf = (w: LifeWorld) => w.rng as unknown as { state: number };
/** 枠の個体を候補に置きかえる。同じ場所に置き、ふさがっていれば place と同じ規則で近くへずらす。世界の乱数は元に戻す。 */
export function swap(w: LifeWorld, j: Job): { placed: number; moved: number } {
  const old = erase(w, findSample(j.slot!).name), dna: Dna = { name: NAME, color: '#ffffff', cells: draw(...j.rows!.split('/')), ...(j.move && j.move !== 'always' ? { move: j.move } : {}) }, keep = stateOf(w).state, count = j.count ?? old.length;
  let placed = 0, moved = 0;
  for (let i = 0; i < count; i++) {
    const at = old[count <= old.length ? Math.floor(i * old.length / count) : i % old.length], n = w.list.length;
    if (!place(w, dna, at.x, at.y, 1, 0)) continue;
    const o = w.list[n];
    placed++;
    moved += Math.hypot(o.x - at.x, o.y - at.y);
  }
  stateOf(w).state = keep;
  w.events.length = 0;
  return { placed, moved: placed ? moved / placed : 0 };
}
/** 画面の「世界へ放つ」と同じ place（散らばりは DROP）で足す。元の生物は1体も消さない。 */
export const DROP = (count: number): number => (count === 1 ? 2 : count < 10 ? 9 : 15);
export function drop(w: LifeWorld, j: Job): { placed: number; moved: number } {
  const dna: Dna = { name: NAME, color: '#ffffff', cells: draw(...j.rows!.split('/')), ...(j.move && j.move !== 'always' ? { move: j.move } : {}) }, herb = w.list.filter((o) => HERBS.includes(w.species[o.dna].name)), [each, places] = j.drop!, spots: { x: number; y: number }[] = [];
  const near = (x: number, y: number) => herb.reduce((n, o) => n + ((o.x - x) ** 2 + (o.y - y) ** 2 <= 576 ? 1 : 0), 0), order = herb.map((o) => ({ x: o.x, y: o.y, n: near(o.x, o.y) })).sort((a, b) => b.n - a.n);
  for (const c of order) if (spots.length < places && spots.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= 60)) spots.push(c);
  const placed = spots.reduce((n, s) => n + place(w, dna, s.x, s.y, each, DROP(each)), 0);
  w.events.length = 0;
  return { placed, moved: 0 };
}
export function setup(j: Job): { w: LifeWorld; placed: number; moved: number } {
  const w = build(j);
  if (j.noTrap) erase(w, 'ハエトリ');
  const r = j.drop ? drop(w, j) : j.rows ? swap(w, j) : { placed: 0, moved: 0 };
  return { w, ...r };
}

/** 個体の記録。時刻は動物を置いたときが0。−1は、まだ起きていない */
export type Person = [sp: number, gen: number, born: number, grown: number, end: number, cause: string, killer: string, live: number, carrion: number, meals: number, firstFood: number, kids: number, spentLow: number];
export interface Result {
  job: Job; placed: number; moved: number; names: string[]; targets: string[]; ms: number; mb: number;
  people: Person[]; /** 食事の間隔の分布。200以上は最後にまとめる */ gaps: number[][];
  /** 100ステップごと：各種の体数と、D2のDNA量 */ pop: number[][]; d2: number[][];
  /** 500ステップごと：各種の のべ出生・餓死・寿命と、食べた相手ごとの被食 */ flow: { births: number[]; starved: number[]; aged: number[]; by: Record<string, number>[] }[];
  /** 100ステップごと、対象ごとの、24マス以内の草食（個体の平均） */ near: (number | null)[][];
  /** 100ステップごと、区画ごとの草食・各対象の数 */ zones: number[][][]; prints: string[]; limited: number;
}
export function run(j: Job): Result {
  const t0 = Date.now(), { w, placed, moved } = setup(j), base = w.tick, now = () => w.tick - base, names = w.species.map((s) => s.name);
  const targets = [...(j.rows ? [NAME] : []), 'カケギツネ', 'オオトラ'].filter((n) => w.species.find((s) => s.name === n)!.pop > 0), ids = targets.map((n) => names.indexOf(n)), herb = HERBS.map((n) => names.indexOf(n));
  const people = new Map<number, Person>(), last = new Map<number, number>(), birth = new Map<number, number>(), gaps = ids.map(() => Array.from({ length: 201 }, () => 0));
  const add = (o: Life, gen: number) => people.set(o.id, [ids.indexOf(o.dna), gen, now(), o.count === w.species[o.dna].body.n ? now() : -1, -1, '', '', 0, 0, 0, -1, 0, 0]);
  for (const o of w.list) if (ids.includes(o.dna)) add(o, 0);
  w.lab = {
    onBrood(kind, dna, parent, child) { if (kind !== 'independent' || !ids.includes(dna)) return; const p = people.get(parent)!; p[11]++; birth.set(parent, now()); add(child as Life, p[1] + 1); },
    onGrown(o) { const p = people.get(o.id); if (p && p[3] < 0) p[3] = now(); },
    onTake(o, source, _a, _d, got) { const p = people.get(o.id); if (!p) return; p[source === 'meat' ? 7 : 8] += got; const l = last.get(o.id); if (l === now()) return; if (l !== undefined) gaps[p[0]][Math.min(200, now() - l)]++; last.set(o.id, now()); p[9]++; if (p[10] < 0) p[10] = now(); },
    onDeath(o, cause, killer) { const p = people.get(o.id); if (!p) return; p[4] = now(); p[5] = cause; p[6] = killer >= 0 ? names[killer] : ''; if (cause === 'starved' && now() - (birth.get(o.id) ?? -1e9) <= 100) p[12] = 1; last.delete(o.id); birth.delete(o.id); },
  };
  const pop: number[][] = [], d2: number[][] = [], flow: Result['flow'] = [], near: Result['near'] = [], zones: number[][][] = [], prints: string[] = [], cols = Math.round(w.width / ZONE.w), rows = Math.round(w.height / ZONE.h), r1 = (v: number) => Math.round(v * 10) / 10;
  const sample = () => {
    pop.push(w.species.map((s) => s.pop));
    d2.push(w.species.map((s) => r1(dnaOf(s.tally, DEFAULT_WEIGHTS))));
    const herbs = w.list.filter((o) => herb.includes(o.dna));
    near.push(ids.map((id) => { if (!j.near) return null; const list = w.list.filter((o) => o.dna === id); return list.length ? r1(list.reduce((a, o) => a + herbs.reduce((b, v) => b + ((v.x - o.x) ** 2 + (v.y - o.y) ** 2 <= 576 ? 1 : 0), 0), 0) / list.length) : null; }));
    if (j.near) { const z = Array.from({ length: cols * rows }, () => Array.from({ length: 1 + ids.length }, () => 0)); for (const o of w.list) { const k = herb.includes(o.dna) ? 0 : ids.indexOf(o.dna) + 1; if (k || herb.includes(o.dna)) z[Math.max(0, Math.min(rows - 1, Math.floor(o.y / ZONE.h))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(o.x / ZONE.w)))][k]++; } zones.push(z); }
    if (now() % 500 === 0) flow.push({ births: w.species.map((s) => s.births), starved: w.species.map((s) => s.deaths.starved), aged: w.species.map((s) => s.deaths.aged), by: w.species.map((s) => Object.fromEntries([...s.killers].map(([k, n]) => [names[k], n]))) });
  };
  sample();
  while (now() < j.steps) { stepWorld(w); if (now() % EACH === 0) sample(); if (now() % 1000 === 0) prints.push(fingerprint(w)); }
  return { job: j, placed, moved: r1(moved), names, targets, ms: Date.now() - t0, mb: Math.round(process.memoryUsage().rss / 1e6), people: [...people.values()].map((p) => p.map((v) => (typeof v === 'number' ? r1(v) : v)) as Person), gaps, pop, d2, flow, near, zones, prints, limited: w.limited };
}
const plain = (j: Job) => { const { w } = setup(j), out: string[] = []; for (let i = 1; i <= j.steps; i++) { stepWorld(w); if (i % 1000 === 0) out.push(fingerprint(w)); } return out; };

/** 手元に組がなければ、報告書に付けた一覧から読む */
export const jobsOf = (set: string): Job[] => (existsSync(`${OUT}/jobs/${set}.json`) ? JSON.parse(readFileSync(`${OUT}/jobs/${set}.json`, 'utf8')) : (JSON.parse(readFileSync('docs/data/report-13-jobs.json', 'utf8')) as Record<string, Job[]>)[set] ?? []) as Job[];
export const fileOf = (j: Job) => `${OUT}/runs/${keyOf(j)}.json`;
export const load = (j: Job): Result => JSON.parse(readFileSync(fileOf(j), 'utf8')) as Result;
if (process.argv[1]?.endsWith('carnivore.ts')) {
  FEATURES.moves = true;
  const [mode, ...rest] = process.argv.slice(2);
  mkdirSync(`${OUT}/runs`, { recursive: true });
  if (mode === 'one') for (const text of rest) { const j = JSON.parse(text) as Job, f = fileOf(j); writeFileSync(`${f}.tmp`, JSON.stringify(run(j))); renameSync(`${f}.tmp`, f); }
  else if (mode === 'plainone') { const j = JSON.parse(rest[0]) as Job, a = load(j).prints, b = plain(j), same = JSON.stringify(a) === JSON.stringify(b); console.log(`${same ? '一致' : '不一致'} ${rest[0]}`); if (!same) process.exitCode = 1; }
  else if (mode === 'run' || mode === 'plain') {
    const t = Date.now(), seenKey = new Set<string>(), list = rest.flatMap(jobsOf).filter((j) => !seenKey.has(keyOf(j)) && seenKey.add(keyOf(j)) && (mode === 'plain' || !existsSync(fileOf(j)))).sort((a, b) => (b.scale ?? 1) - (a.scale ?? 1) || b.steps - a.steps);
    let next = 0, bad = 0;
    const work = async () => { while (next < list.length) { const j = list[next++]; const failed = await new Promise<number>((ok) => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', '--max-old-space-size=6000', 'scripts/carnivore.ts', mode === 'run' ? 'one' : 'plainone', JSON.stringify(j)], { stdio: ['ignore', mode === 'run' ? 'ignore' : 'inherit', 'inherit'] }).on('close', (c) => ok(c ? 1 : 0))); bad += failed; } };
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 11) }, work));
    if (bad) process.exitCode = 1;
    console.log(`${rest.join('・')}：${list.length}件（失敗${bad}）${Math.round((Date.now() - t) / 1000)}秒`);
  } else console.log('使い方は、このファイルの先頭を見てください');
}
