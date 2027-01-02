/**
 * 第12回の調査。純肉食2種（カケギツネ・オオトラ）の、狩り・エネルギー収支・絶滅前後の獲物数を、同じ試行から測る。
 *   npm run hunt -- run          シード7〜30を30,000ステップ（JOBS=並列数、はじめは10）。途中で止めても続きから
 *   npm run hunt -- check        計測なしの同じ世界と、最後まで一致するかを全シードで確かめる
 *   npm run hunt-report          集計（scripts/hunt-report.ts）
 * 観察は読むだけで、乱数を使わず、世界を書き換えない。結果は survey-out/r12/
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { CELLS, FANG, GRAZE, MOTOR } from '../src/life/cells.ts';
import { sightOf } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { buildWorld, OLD_SHOWCASE } from '../src/life/scenarios.ts';
import { DEFAULT_WEIGHTS, dnaOf, totalTally } from '../src/life/score.ts';
import { stepWorld, type Lab, type Life } from '../src/life/world.ts';
import { fingerprint } from './fingerprint.ts';

export const OUT = 'survey-out/r12', STEPS = 30000, SAMPLE = 20, SEEDS = Array.from({ length: 24 }, (_, i) => i + 7), TARGETS = ['カケギツネ', 'オオトラ'];
/** 同じ組の遭遇を続きとみなす間隔。追う相手を覚えている長さ（look の40ステップ）に合わせる */
export const GAP = 40;
const FOOD = CELLS.map((c) => c.food);
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

/** 個体1体の記録。時刻は世界を始めてからのステップ。−1は、まだ起きていない */
export interface Person {
  id: number; sp: number; root: boolean; born: number; eyes: boolean; grown: number; end: number; cause: string; killer: string; sizeAtEnd: number;
  e0: number; e1: number; /** 収入 */ meat: number; carrion: number; /** 支出 */ upkeep: number; move: number; grow: number; birth: number; bitten: number; torn: number;
  see: number; lock: number; touch: number; live: number; food: number; firstSource: string; last: number; mealsLive: number; mealsCarrion: number; kids: number; kidsAfter: number; blind: boolean; /** 天敵から逃げていたステップ */ flee: number;
  /** 幼体と成体で過ごしたステップと、その間の維持＋移動 */ steps: [number, number]; spend: [number, number];
}
/** 遭遇1回。捕食者と獲物の組ごと。touch は最初に口が触れた時刻、locks は追う相手に選んだ回数 */
export interface Meet {
  by: number; sp: number; prey: number; kind: string; adult: boolean; preyAdult: boolean; start: number; sensed: boolean; touch: number; locks: number; lockSteps: number; touchSteps: number; readySteps: number; fullSteps: number;
  hits: number; shell: number; cells: number; cells0: number; preyCount: number; kill: boolean; end: number; why: string;
}
/** 生きた獲物・死骸からの食事1回（同じステップの複数の口は1回に数える） */
export type Meal = [id: number, tick: number, live: 0 | 1, got: number, adult: 0 | 1];
export interface Near { pop: number; sensing: number; herb: number; prey: number; nearHerb: number; nearPrey: number; /** 追う対象になる大きさ（自分の1/5より大きい）の獲物 */ chase: number; nearChase: number; anyPrey: number; dist: number | null; corpse: number }
export interface Run {
  seed: number; names: string[]; herd: Record<string, number>; d2: Record<string, number[]>; pop: Record<string, number[]>; gone: (number | null)[];
  people: Person[]; meets: Meet[]; meals: Meal[]; births: [id: number, tick: number, left: number][];
  take: { sp: number; live: boolean; amount: number; due: number; got: number }[]; leftover: number[];
  /** 20ステップごと。[時刻, 各種の個体数, 食べられる死骸の量, 対象ごとのまわり] */
  line: { t: number; pop: number[]; carrion: number; near: Near[] }[];
  /** 100ステップごとの、各種ののべ出生・餓死・被食・寿命 */
  flow: { t: number; births: number[]; starved: number[]; eaten: number[]; aged: number[] }[];
  killersOfPrey: Record<string, Record<string, number>>; last: (Near | null)[]; prints: string[]; maxError: number;
}

export function survey(seed: number, steps = STEPS): Run {
  const w = buildWorld(OLD_SHOWCASE, P, seed), t0 = w.tick, now = () => w.tick - t0, ids = TARGETS.map((n) => w.species.find((s) => s.name === n)!.id), spOf = (o: Life) => ids.indexOf(o.dna);
  const names = w.species.map((s) => s.name), people = new Map<number, Person>(), meets: Meet[] = [], open = new Map<number, Map<number, Meet & { active: number }>>(), meals: Meal[] = [], births: Run['births'] = [];
  const take = ids.flatMap((_, sp) => [true, false].map((live) => ({ sp, live, amount: 0, due: 0, got: 0 }))), leftover = ids.map(() => 0), last: (Near | null)[] = ids.map(() => null), gone: (number | null)[] = ids.map(() => null);
  const add = (o: Life, root: boolean) => people.set(o.id, {
    id: o.id, sp: spOf(o), root, born: now(), eyes: o.eyes.length > 0, grown: o.count === w.species[o.dna].body.n ? now() : -1, end: -1, cause: '', killer: '', sizeAtEnd: 0, e0: o.energy, e1: 0, meat: 0, carrion: 0, upkeep: 0, move: 0, grow: 0, birth: 0, bitten: 0, torn: 0,
    see: -1, lock: -1, touch: -1, live: -1, food: -1, firstSource: '', last: -1, mealsLive: 0, mealsCarrion: 0, kids: 0, kidsAfter: 0, blind: false, flee: 0, steps: [0, 0], spend: [0, 0] });
  for (const o of w.list) if (spOf(o) >= 0) add(o, true);
  const herd = Object.fromEntries(w.species.map((s) => [s.name, s.pop]));
  const isHerb = (o: Life) => o.kinds[GRAZE] > 0 && o.kinds[MOTOR] > 0 && !o.kinds[FANG], isPrey = (o: Life, dna: number) => !w.species[o.dna].body.rooted && o.dna !== dna;
  const grown = (o: Life) => o.count === w.species[o.dna].body.n;

  const meet = (o: Life, foe: Life, sensed: boolean) => {
    let list = open.get(o.id);
    if (!list) open.set(o.id, list = new Map());
    let m = list.get(foe.id);
    if (!m) { m = { by: o.id, sp: spOf(o), prey: foe.id, kind: names[foe.dna], adult: grown(o), preyAdult: grown(foe), start: now(), sensed, touch: -1, locks: 0, lockSteps: 0, touchSteps: 0, readySteps: 0, fullSteps: 0, hits: 0, shell: 0, cells: 0, cells0: foe.count, preyCount: foe.count, kill: false, end: -1, why: '', active: now() }; list.set(foe.id, m); }
    m.active = now();
    return m;
  };
  const close = (m: Meet & { active: number }, why: string) => { const { active, ...rest } = m; meets.push({ ...rest, end: active, why }); open.get(m.by)!.delete(m.prey); };
  const around = (o: Life) => {
    const r = Math.max(P.sight, sightOf(o.eyes.length, P));
    let herb = 0, prey = 0, chase = 0, dist = Infinity;
    for (const v of w.list) if (isPrey(v, o.dna)) { const d = Math.hypot(v.x - o.x, v.y - o.y); dist = Math.min(dist, d); if (d <= r) { prey++; if (isHerb(v)) herb++; if (v.count * 5 > o.count) chase++; } }
    let corpse = 0;
    for (let y = Math.max(0, Math.ceil(o.y - r)); y <= Math.min(w.height - 1, o.y + r); y++) for (let x = Math.max(0, Math.ceil(o.x - r)); x <= Math.min(w.width - 1, o.x + r); x++) { const v = w.carrion[y * w.width + x]; if (v > 0.5 && (x - o.x) ** 2 + (y - o.y) ** 2 <= r * r) corpse += v; }
    return { herb, prey, chase, dist, corpse };
  };
  const chasing = (o: Life) => o.until > w.tick && !o.flee && o.targetId > 0 && w.slots[o.target]?.id === o.targetId;
  const nearOf = (dna: number): Near => {
    const list = w.list.filter((o) => o.dna === dna && !o.dead), v = list.map(around), mean = (f: (x: (typeof v)[number]) => number) => (v.length ? v.reduce((a, x) => a + f(x), 0) / v.length : 0);
    return { pop: list.length, sensing: list.length ? list.filter(chasing).length / list.length : 0, herb: w.list.filter((o) => !o.dead && isHerb(o)).length, prey: w.list.filter((o) => !o.dead && isPrey(o, dna)).length, nearHerb: mean((x) => x.herb), nearPrey: mean((x) => x.prey), chase: w.list.filter((o) => !o.dead && isPrey(o, dna) && o.count * 5 > w.species[dna].body.n).length, nearChase: mean((x) => x.chase), anyPrey: mean((x) => (x.prey ? 1 : 0)), dist: v.some((x) => x.dist < Infinity) ? mean((x) => (x.dist < Infinity ? x.dist : 0)) : null, corpse: mean((x) => x.corpse) };
  };

  const killersOfPrey: Run['killersOfPrey'] = {};
  let maxError = 0;
  const lab: Lab = {
    onSee(o) { const p = people.get(o.id); if (p && p.see < 0) p.see = now(); },
    onBite(o, foe, shell, broke) {
      const p = people.get(o.id);
      if (!p) return;
      const m = meet(o, foe, false);
      if (m.touch < 0) { m.touch = now(); m.preyCount = foe.count; }
      if (p.touch < 0) { p.touch = now(); p.blind = p.see < 0; }
      m.hits++;
      if (shell) m.shell++;
      if (broke) m.cells++;
    },
    onTake(o, source, amount, due, got) {
      const p = people.get(o.id);
      if (!p) return;
      const live = source === 'meat', s = take.find((v) => v.sp === p.sp && v.live === live)!;
      s.amount += amount; s.due += due; s.got += got;
      if (live) p.meat += got; else p.carrion += got;
      if (p.food < 0) { p.food = now(); p.firstSource = live ? '生きた獲物' : '死骸'; }
      if (live && p.live < 0) p.live = now();
      const prev = meals.slice(-2).find((m) => m[0] === o.id && m[1] === now() && m[2] === (live ? 1 : 0));
      if (prev) prev[3] += got;
      else { meals.push([o.id, now(), live ? 1 : 0, got, grown(o) ? 1 : 0]); if (live) p.mealsLive++; else p.mealsCarrion++; }
      p.last = now();
    },
    onSpend(o, why, amount) { const p = people.get(o.id); if (!p) return; p[why] += amount; if (why === 'upkeep') { const k = p.grown >= 0 ? 1 : 0; p.steps[k]++; p.spend[k] += amount; } },
    onMove(o, cost) { const p = people.get(o.id); if (p) { p.move += cost; p.spend[p.grown >= 0 ? 1 : 0] += cost; } },
    onGrown(o) { const p = people.get(o.id); if (p && p.grown < 0) p.grown = now(); },
    onBrood(kind, dna, parent, child) {
      if (kind !== 'independent' || !ids.includes(dna)) return;
      const c = child as Life, p = people.get(parent), mum = w.list.find((o) => o.id === parent);
      add(c, false);
      if (p) { p.kids++; if (p.food >= 0) p.kidsAfter++; }
      if (mum) births.push([parent, now(), mum.energy / mum.capacity]);
    },
    onDeath(o, cause, killer) {
      const p = people.get(o.id), k = killer >= 0 ? names[killer] : '';
      if (p) {
        Object.assign(p, { end: now(), cause, killer: k, sizeAtEnd: o.count, e1: o.energy });
        maxError = Math.max(maxError, Math.abs(p.e0 + p.meat + p.carrion - p.upkeep - p.move - p.grow - p.birth - p.bitten - p.torn - o.energy));
        if (w.species[o.dna].pop === 1) { last[p.sp] = nearOf(o.dna); gone[p.sp] = now(); }
        for (const m of [...open.get(o.id)?.values() ?? []]) close(m, '捕食者が死んだ');
        open.delete(o.id);
      }
      if (killer >= 0 && ids.includes(killer)) { let left = Math.max(0, o.energy); const b = w.species[o.dna].body; for (let i = 0; i < b.n; i++) if (o.hp[i]) left += FOOD[b.kind[i]]; leftover[ids.indexOf(killer)] += left; }
      const e = (killersOfPrey[names[o.dna]] ??= {}); e[k || cause] = (e[k || cause] ?? 0) + 1;
      for (const [by, list] of open) {
        const m = list.get(o.id);
        if (!m) continue;
        // die は攻撃した側の処理の中で呼ばれる。同じステップに最後に攻撃した同じ種を、仕留めた側とみなす
        m.kill = cause === 'eaten' && killer === ids[m.sp] && biter === by;
        close(m, m.kill ? '仕留めた' : '獲物が死んだ（ほかの原因）');
      }
    },
  };
  let biter = -1;
  const onBite = lab.onBite!;
  lab.onBite = (o, foe, shell, broke) => { biter = o.id; onBite(o, foe, shell, broke); };
  w.lab = lab;

  const line: Run['line'] = [], flow: Run['flow'] = [], prints: string[] = [], d2: Run['d2'] = {}, pop: Run['pop'] = {};
  const sample = () => {
    if (now() % SAMPLE === 0) { let carrion = 0; for (const v of w.carrion) if (v > 0.2) carrion += v; line.push({ t: now(), pop: w.species.map((s) => s.pop), carrion, near: ids.map(nearOf) }); }
    if (now() % 100 === 0) flow.push({ t: now(), births: w.species.map((s) => s.births), starved: w.species.map((s) => s.deaths.starved), eaten: w.species.map((s) => s.deaths.eaten), aged: w.species.map((s) => s.deaths.aged) });
  };
  sample();
  const touched = new Set<Life>(), readyFor = new Set<Life>(), aim = new Map<number, number>();
  while (now() < steps) {
    stepWorld(w);
    for (const o of w.list) {
      const p = people.get(o.id);
      if (!p) continue;
      if (chasing(o)) { const m = meet(o, w.slots[o.target]!, true); if (aim.get(o.id) !== m.prey) m.locks++; aim.set(o.id, m.prey); m.lockSteps++; if (p.lock < 0) p.lock = now(); } else aim.delete(o.id);
      if (o.until > w.tick && o.flee) p.flee++;
      // 口が触れているか。ステップの終わりの位置で見る（攻撃した相手は onBite で数える）
      const b = w.species[o.dna].body;
      touched.clear();
      readyFor.clear();
      for (let i = 0; i < b.n; i++) if (b.kind[i] === FANG && o.hp[i]) for (let d = 0; d < 4; d++) {
        const x = o.x + b.rx[o.dir][i] + DX[d], y = o.y + b.ry[o.dir][i] + DY[d];
        if (x < 0 || y < 0 || x >= w.width || y >= w.height) continue;
        const s = w.surface[y * w.width + x], foe = s > 0 ? w.slots[s - 1] : null;
        if (!foe || foe.dna === o.dna) continue;
        touched.add(foe);
        if (o.ready[i] <= w.tick + 1) readyFor.add(foe);
      }
      for (const foe of touched) {
        const m = meet(o, foe, false);
        if (m.touch < 0) { m.touch = now(); m.preyCount = foe.count; }
        m.touchSteps++;
        if (readyFor.has(foe)) m.readySteps++;
        if (o.energy > o.capacity * P.satiety) m.fullSteps++;
        if (p.touch < 0) { p.touch = now(); p.blind = p.see < 0; }
      }
    }
    for (const [, list] of open) for (const m of [...list.values()]) if (now() - m.active > GAP) close(m, m.touch >= 0 ? '離れた' : '見失った・別の相手へ');
    sample();
    if (now() % 1000 === 0) prints.push(fingerprint(w));
    if (now() === 8000 || now() === steps) { const all = dnaOf(totalTally(w), DEFAULT_WEIGHTS); for (const s of w.species) { (d2[s.name] ??= []).push(dnaOf(s.tally, DEFAULT_WEIGHTS) / all * 100); (pop[s.name] ??= []).push(s.pop); } }
  }
  for (const [, list] of open) for (const m of [...list.values()]) close(m, '観測終了');
  for (const o of w.list) { const p = people.get(o.id); if (p) { p.e1 = o.energy; p.sizeAtEnd = o.count; maxError = Math.max(maxError, Math.abs(p.e0 + p.meat + p.carrion - p.upkeep - p.move - p.grow - p.birth - p.bitten - p.torn - o.energy)); } }
  return { seed, names, herd, d2, pop, gone, people: [...people.values()], meets, meals, births, take, leftover, line, flow, killersOfPrey, last, prints, maxError };
}

const printsOf = (seed: number): string[] => { const w = buildWorld(OLD_SHOWCASE, P, seed), out: string[] = []; for (let i = 1; i <= STEPS; i++) { stepWorld(w); if (i % 1000 === 0) out.push(fingerprint(w)); } return out; };

if (process.argv[1]?.endsWith('hunt.ts')) {
  const [mode, a, b] = process.argv.slice(2), file = (s: number | string) => `${OUT}/${s}.json`;
  mkdirSync(OUT, { recursive: true });
  if (mode === 'one') { writeFileSync(`${file(a)}.tmp`, JSON.stringify(survey(Number(a), Number(b ?? STEPS)))); renameSync(`${file(a)}.tmp`, file(a)); }
  else if (mode === 'plain') { writeFileSync(`${OUT}/plain-${a}.tmp`, JSON.stringify(printsOf(Number(a)))); renameSync(`${OUT}/plain-${a}.tmp`, file(`plain-${a}`)); }
  else if (mode === 'run' || mode === 'check') {
    const t = Date.now(), list = SEEDS.filter((s) => !existsSync(file(mode === 'run' ? s : `plain-${s}`)));
    let next = 0, bad = 0;
    const work = async () => { while (next < list.length) { const s = list[next++]; bad += await new Promise<number>((ok) => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/hunt.ts', mode === 'run' ? 'one' : 'plain', String(s)], { stdio: 'inherit' }).on('close', (c) => ok(c ? 1 : 0))); } };
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 10) }, work));
    console.log(`${list.length}件（失敗${bad}）${Math.round((Date.now() - t) / 1000)}秒`);
    if (mode === 'check') { const both = SEEDS.filter((s) => existsSync(file(s)) && existsSync(file(`plain-${s}`))), same = both.filter((s) => JSON.stringify((JSON.parse(readFileSync(file(s), 'utf8')) as Run).prints) === readFileSync(file(`plain-${s}`), 'utf8')); console.log(`計測あり・なしの一致：${same.length}/${both.length}シード`); }
  } else console.log('使い方は、このファイルの先頭を見てください');
}
