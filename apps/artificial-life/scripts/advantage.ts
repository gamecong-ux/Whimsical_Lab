/**
 * どんな設計が有利かを調べる。落ち着いた「はじまりの大地」へ、体の合計が同じくらいになる数を放し、
 * 後半の平均占有率を測る。D0〜D3 の占有率は、同じ世界の同じ時点から同時に数える。1行に1回分のJSONを出す。
 * 例：node --experimental-strip-types scripts/advantage.ts random 0 30            （乱数の番号 0〜29 を1シードずつ）
 *     node --experimental-strip-types scripts/advantage.ts samples 11,12          （サンプル11種）
 *     node --experimental-strip-types scripts/advantage.ts list designs.json 7,8  （書き出した設計を複数シードで）
 *     node --experimental-strip-types scripts/advantage.ts world 7,8 30000        （何も放さず、サンプル11種の世界を長く進める）
 *     node --experimental-strip-types scripts/advantage.ts now 7,8 8000           （第13回までの14種の「はじまりの大地」を進める）
 * 最後に S1 や M2 を付けると、その実験の法則（scripts/laws.ts）で測る。まとめて測るのは scripts/survey.ts
 */
import { readFileSync } from 'node:fs';
import { Rng } from '../src/sim/rng.ts';
import type { CellKind } from '../src/life/cells.ts';
import { DNA_SIZE, traitsOf, type DnaCell } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { SAMPLES } from '../src/life/samples.ts';
import { buildWorld, OLD_SHOWCASE, SHOWCASE_13 } from '../src/life/scenarios.ts';
import { dnaOf, percentOf, PRESETS, totalTally, type Weights } from '../src/life/score.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { place, stepWorld, type Lab, type LifeWorld } from '../src/life/world.ts';
import { LAWS } from './laws.ts';

/** 調査の土台は、第10回までの11種の世界。now だけは、この調査をしたときの14種の世界（第13回まで。第14回で初期生物を変える前）で測る */
const scene = process.argv[2] === 'now' ? SHOWCASE_13 : OLD_SHOWCASE;
const LEAD = 1000, STEPS = 4000, FROM = 2000, CELLS_IN = 120, SPOTS = 5;
export interface Entry { id: string; cells: DnaCell[] }

const ROLES: Record<string, [CellKind[], CellKind[]]> = { // 必ず持つもの、足すもの
  植物: [['photo', 'gonad'], ['photo', 'photo', 'photo', 'store', 'shell', 'gonad']],
  食虫植物: [['photo', 'fang', 'gonad'], ['photo', 'fang', 'store', 'shell', 'gonad']],
  草食: [['graze', 'motor', 'sense', 'gonad'], ['graze', 'motor', 'motor', 'store', 'shell', 'gonad', 'sense']],
  肉食: [['fang', 'motor', 'sense', 'gonad'], ['fang', 'motor', 'motor', 'store', 'shell', 'gonad', 'sense']],
  分解: [['rot', 'motor', 'sense', 'gonad'], ['rot', 'motor', 'motor', 'store', 'shell', 'gonad', 'sense']],
  雑食: [['graze', 'fang', 'motor', 'sense', 'gonad'], ['graze', 'fang', 'rot', 'motor', 'motor', 'store', 'gonad']],
};
export function randomDesign(n: number): Entry {
  const rng = new Rng(1000 + n * 7919), names = Object.keys(ROLES), role = names[n % names.length], [must, more] = ROLES[role];
  for (;;) {
    const size = Math.max(must.length, Math.round(3 * 10 ** rng.next())); // 3〜30細胞。小さいほうも同じくらい試す
    const kinds = [...must];
    while (kinds.length < size) kinds.push(more[rng.int(more.length)]);
    rng.shuffle(kinds);
    const cells: DnaCell[] = [{ x: 6, y: 6, kind: kinds[0], dir: 0 }], used = new Set(['6,6']);
    while (cells.length < kinds.length) {
      const c = cells[rng.int(cells.length)], d = rng.int(4), x = c.x + [0, 1, 0, -1][d], y = c.y + [-1, 0, 1, 0][d];
      if (x < 0 || y < 0 || x >= DNA_SIZE || y >= DNA_SIZE || used.has(`${x},${y}`)) continue;
      used.add(`${x},${y}`);
      cells.push({ x, y, kind: kinds[cells.length], dir: 0 });
    }
    const t = traitsOf(cells, P);
    if (!t.errors.length && !t.warnings.length) return { id: `${role}${n}`, cells };
  }
}

const total = (w: LifeWorld, D: Weights) => dnaOf(totalTally(w), D);
/** 餓死したときの育ち具合と、初めて動物を食べられたかを数える。法則には影響しない。 */
function watch(w: LifeWorld, law: Lab) {
  const grown = new Set(w.list.filter((o) => o.count === w.species[o.dna].body.n).map((o) => o.id)), old = new Set(w.list.map((o) => o.id)), ate = new Set<number>();
  const seen = new Map<number, { young: number; adult: number; hunters: number }>();
  const at = (dna: number) => seen.get(dna) ?? (seen.set(dna, { young: 0, adult: 0, hunters: 0 }), seen.get(dna)!);
  w.lab = { ...law,
    onGrown: (o) => { grown.add(o.id); },
    onDeath: (o, cause) => { if (cause === 'starved') at(o.dna)[grown.has(o.id) ? 'adult' : 'young']++; grown.delete(o.id); ate.delete(o.id); },
    onMeat: (o) => { if (!old.has(o.id) && !ate.has(o.id)) { ate.add(o.id); at(o.dna).hunters++; } } };
  return at;
}

const bases = new Map<number, unknown>();
function run(e: Entry, seed: number, law: Lab) {
  if (!bases.has(seed)) { const b = buildWorld(scene, P, seed, undefined, law); for (let i = 0; i < LEAD; i++) stepWorld(b); bases.set(seed, takeSnapshot(b)); }
  const w = openSnapshot(bases.get(seed))!, each = Math.max(1, Math.round(CELLS_IN / e.cells.length / SPOTS));
  w.lab = law; // 保存には法則が入らないので、付け直す
  for (let i = 0; i < SPOTS; i++) place(w, { name: '挑戦者', color: '#ffffff', cells: e.cells }, 15 + w.rng.int(w.width - 30), 15 + w.rng.int(w.height - 30), each, 10);
  const at = watch(w, law), s = w.species.find((v) => v.name === '挑戦者')!, n = (STEPS - FROM) / 20;
  const sum = w.species.map(() => [0, 0, 0, 0, 0]);
  let gone: number | null = null;
  for (let i = 1; i <= STEPS; i++) {
    stepWorld(w);
    if (!s.pop) gone ??= i;
    if (i <= FROM || i % 20) continue;
    PRESETS.forEach((p, d) => { const all = total(w, p.weights); w.species.forEach((v, k) => { sum[k][d] += percentOf(dnaOf(v.tally, p.weights), all) / n; }); });
    w.species.forEach((v, k) => { sum[k][4] += v.pop / n; });
  }
  const { young, adult, hunters } = at(s.id), D = s.deaths;
  return { share: sum[s.id][0], D: sum[s.id].slice(0, 4), popAvg: sum[s.id][4], pop: s.pop, placed: s.placed, births: s.births, ...D, dead: D.starved + D.eaten + D.aged, young, adult, hunters, gone,
    others: Object.fromEntries(w.species.filter((v) => v !== s).map((v) => [v.name, sum[v.id]])) };
}

/** 何も放さない世界。100ステップごとの個体数と細胞の内訳を残す。 */
function long(seed: number, steps: number, law: Lab, extra: Entry[] = []) {
  const w = buildWorld(scene, P, seed, undefined, law);
  // 候補は、サンプルと同じように散らして足す。1種あたり合計約240細胞
  for (const e of extra) for (let g = 0; g < 6; g++) place(w, { name: e.id, color: '#ffffff', cells: e.cells }, 12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24), Math.max(1, Math.round(40 / e.cells.length)), 12);
  const at = watch(w, law), start = w.tick, rows: unknown[] = [], gone = w.species.map((): number | null => null), marks: unknown[] = [];
  for (let i = 1; i <= steps; i++) {
    stepWorld(w);
    w.species.forEach((s, k) => { if (!s.pop) gone[k] ??= i; });
    if (i % 100 === 0) rows.push(w.species.map((s) => [s.pop, ...s.tally]));
    if (i === 8000 || i === steps) marks.push({ at: i, species: w.species.map((s) => ({ births: s.births, placed: s.placed, ...s.deaths, ...at(s.id), meat: s.gained.meat })) });
  }
  return { seed, start, steps, names: w.species.map((s) => s.name), gone, marks, rows, limited: w.limited };
}

const args = process.argv.slice(2), lawId = LAWS[args.at(-1)!] ? args.pop()! : 'S0', law = LAWS[lawId].lab;
const [mode, a, b] = args, nums = (v: string) => v.split(',').map(Number);
if (mode === 'world' || mode === 'now') for (const seed of nums(a)) console.log(JSON.stringify({ law: lawId, ...long(seed, Number(b), law) }));
else if (mode === 'join') { // join 設計.json シード ステップ：1種ずつ、サンプルの世界に加える
  for (const e of JSON.parse(readFileSync(a, 'utf8')) as Entry[]) for (const seed of nums(b)) console.log(JSON.stringify({ law: lawId, id: e.id, ...long(seed, Number(args[3]), law, [e]) }));
} else if (mode === 'all') { // all 設計.json シード ステップ：全種を一度に加える
  const list = JSON.parse(readFileSync(a, 'utf8')) as Entry[];
  for (const seed of nums(b)) console.log(JSON.stringify({ law: lawId, id: 'all', ...long(seed, Number(args[3]), law, list) }));
} else {
  const entries: Entry[] = mode === 'random' ? Array.from({ length: Number(b) - Number(a) }, (_, i) => randomDesign(Number(a) + i))
    : mode === 'samples' ? SAMPLES.slice(0, 11).map((s) => ({ id: s.name, cells: s.cells })) : JSON.parse(readFileSync(a, 'utf8'));
  const seeds = mode === 'random' ? null : nums(mode === 'samples' ? a : b);
  entries.forEach((e, i) => { for (const seed of seeds ?? [7 + (Number(a) + i) % 4]) console.log(JSON.stringify({ id: e.id, cells: e.cells, seed, law: lawId, ...run(e, seed, law) })); });
}
