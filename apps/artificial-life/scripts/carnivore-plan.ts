/** 第13回の試行の組を作る：node --experimental-strip-types scripts/carnivore-plan.ts 組の名前 …。候補の選び方は docs/data/report-13-picks.json に残す */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { OUT, type Job } from './carnivore.ts';
import type { MoveRule } from '../src/life/dna.ts';
import { neighbours, pool, type Shape } from './carnivore-pool.ts';

const PICKS = 'docs/data/report-13-picks.json';
export interface Picks { second: { rows: string; why: string }[]; added: { rows: string; why: string }[]; moves: string[]; final: { id: string; rows: string; move: MoveRule; why: string }[] }
export const picks = (): Picks => JSON.parse(readFileSync(PICKS, 'utf8')) as Picks;
export const slotOf = (rows: string): 'fox' | 'tiger' => (rows.replace(/[./]/g, '').length >= 13 ? 'tiger' : 'fox');
const seeds = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const first = (): Shape[] => (existsSync(`${OUT}/pool.json`) ? JSON.parse(readFileSync(`${OUT}/pool.json`, 'utf8')) : (JSON.parse(readFileSync('docs/data/report-13-designs.json', 'utf8')) as { pool: Shape[] }).pool) as Shape[];
const cross = (list: Omit<Job, 'seed'>[], s: number[]): Job[] => list.flatMap((j) => s.map((seed) => ({ seed, ...j })));
const of = (rows: string): Pick<Job, 'rows' | 'slot'> => ({ rows, slot: slotOf(rows) });
const T = 30000, pick = (id: string): Omit<Job, 'seed'> => { const f = picks().final.find((v) => v.id === id)!; return { steps: T, near: true, ...of(f.rows), ...(f.move === 'always' ? {} : { move: f.move }) }; };
const L1 = 'ffsff/bb^bh/^^^^^/.o.o.', base: Omit<Job, 'seed'> = { steps: T, near: true };
const SETS: Record<string, () => Job[]> = {
  c0: () => cross([{ steps: 30000, near: true }], seeds(7, 30)),
  c1: () => cross([{ steps: 30000, near: true, noTrap: true }], seeds(7, 30)),
  a1: () => { writeFileSync(`${OUT}/pool.json`, JSON.stringify(pool())); return [...cross([{ steps: 5000 }], seeds(31, 33)), ...cross(first().map((s) => ({ steps: 5000, ...of(s.rows) })), seeds(31, 33))]; },
  a1b: () => { const known = first().filter((s) => !/ の1か所違い$/.test(s.from)), top = JSON.parse(readFileSync(`${OUT}/top.json`, 'utf8')) as string[], more = neighbours(top, known.map((s) => s.rows), 5); writeFileSync(`${OUT}/pool.json`, JSON.stringify([...known, ...more])); return cross(more.map((s) => ({ steps: 5000, ...of(s.rows) })), seeds(31, 33)); },
  // 最終確認
  a3: () => cross([base, ...picks().final.map((f) => pick(f.id))], seeds(40, 63)),
  // ハエトリなし
  c2: () => cross(['S1', 'M1', 'L1'].map((id) => ({ ...pick(id), noTrap: true })), seeds(40, 63)),
  // 1か所だけ戻す
  a4: () => cross([{ ...base, ...of(L1) }, { ...base, ...of('ffsff/hb^bb/^^^^^/.o.o.'), move: 'food' }, { ...base, ...of('ffsff/bb^bb/^^^^^/.o.o.'), move: 'food' }, { ...base, ...of('sof/^^f') }, { ...base, ...of('.sf/f^f/.^./.o.') }], seeds(40, 51)),
  // L1の1か所違いだけ、残りのシードにも広げる
  a4b: () => cross(['ffsff/hb^bb/^^^^^/.o.o.', 'ffsff/bb^bb/^^^^^/.o.o.'].map((r) => ({ ...base, ...of(r), move: 'food' as const })), seeds(52, 63)),
  // 殻だけを変えた対。ハエトリあり・なし
  c3: () => cross([...[false, true].flatMap((noTrap) => ['fsf/^h^/^o^', 'fsf/^^^/^o^'].map((r) => ({ ...base, ...of(r), ...(noTrap ? { noTrap } : {}) }))), { ...base, ...of('ffsff/bb^bb/^^^^^/.o.o.'), move: 'food' as const, noTrap: true }], seeds(40, 51)),
  // 初期総細胞数を枠の基準（カケギツネ175、オオトラ256）に近づける。最後は、L1をカケギツネの枠に置く
  a5: () => cross([{ ...pick('S1'), count: 29 }, { ...pick('M2'), count: 16 }, { ...pick('L1'), count: 15 }, { ...pick('L1'), slot: 'fox', count: 10 }], seeds(40, 51)),
  // 現行14種と、そこからハエトリだけを除いた13種
  d: () => cross([false, true].flatMap((noTrap) => [base, pick('S1'), pick('M1'), pick('L1')].map((j) => ({ ...j, world: 14 as const, ...(noTrap ? { noTrap } : {}) }))), seeds(64, 69)),
  // 画面から放すのと同じ置き方。現行14種はそのまま残す。20体を1か所／8体を2か所
  play: () => cross(([[20, 1], [8, 2]] as [number, number][]).flatMap((drop) => [...['S1', 'M1', 'L1', 'L2'].map(pick), { ...base, ...of('fsf/^^^/.o.') }].map((j) => ({ ...j, near: false, world: 14 as const, drop }))), seeds(82, 93)),
  // 60,000まで延ばす（はじめの30,000は最終確認と同じ世界）
  long: () => cross([false, true].flatMap((noTrap) => ['M1', 'L1'].map((id) => ({ ...pick(id), steps: 60000, near: false, ...(noTrap ? { noTrap } : {}) }))), seeds(40, 51)),
  // 広さ
  b: () => cross([1, 2, 1.5, 3].flatMap((scale) => [{ ...base, scale }, { ...pick('L1'), scale }]), seeds(70, 75)),
  b2: () => cross([1, 2].flatMap((scale) => [{ ...base, scale }, { ...pick('L1'), scale }]), seeds(76, 81)),
  a2b: () => cross(picks().added.map((s) => ({ steps: 10000, ...of(s.rows) })), seeds(34, 39)),
  a2: () => { const p = picks(); return cross([{ steps: 10000 }, ...p.second.map((s) => ({ steps: 10000, ...of(s.rows) })), ...p.moves.flatMap((r) => (['hungry', 'food'] as const).map((move) => ({ steps: 10000, ...of(r), move })))], seeds(34, 39)); },
};
if (process.argv[1]?.endsWith('carnivore-plan.ts')) {
  mkdirSync(`${OUT}/jobs`, { recursive: true });
  for (const name of process.argv.slice(2)) { const jobs = SETS[name](); writeFileSync(`${OUT}/jobs/${name}.json`, JSON.stringify(jobs)); console.log(name, jobs.length); }
}
export { SETS, cross, of, seeds };
