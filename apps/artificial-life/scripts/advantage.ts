/**
 * どんな設計が有利かを調べる。落ち着いた「はじまりの大地」へ、体の合計が同じくらいになる数を放し、
 * 後半の平均占有率を測る。設計はサンプルと、乱数で作ったもの。
 * 例：node --experimental-strip-types scripts/advantage.ts random 0 30   （乱数の番号 0〜29 を1シードずつ）
 *     node --experimental-strip-types scripts/advantage.ts list designs.json 7,8,9   （書き出した設計を複数シードで）
 */
import { readFileSync } from 'node:fs';
import { Rng } from '../src/sim/rng.ts';
import type { CellKind } from '../src/life/cells.ts';
import { DNA_SIZE, traitsOf, type DnaCell } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { SAMPLES } from '../src/life/samples.ts';
import { buildWorld, SCENARIOS } from '../src/life/scenarios.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { place, stepWorld } from '../src/life/world.ts';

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

const bases = new Map<number, unknown>();
function run(e: Entry, seed: number) {
  if (!bases.has(seed)) { const b = buildWorld(SCENARIOS[0], P, seed); for (let i = 0; i < LEAD; i++) stepWorld(b); bases.set(seed, takeSnapshot(b)); }
  const w = openSnapshot(bases.get(seed))!, each = Math.max(1, Math.round(CELLS_IN / e.cells.length / SPOTS));
  for (let i = 0; i < SPOTS; i++) place(w, { name: '挑戦者', color: '#ffffff', cells: e.cells }, 15 + w.rng.int(w.width - 30), 15 + w.rng.int(w.height - 30), each, 10);
  const s = w.species.find((v) => v.name === '挑戦者')!;
  let sum = 0, k = 0;
  for (let i = 1; i <= STEPS; i++) { stepWorld(w); if (i > FROM && i % 20 === 0) { sum += s.mass / Math.max(1, w.species.reduce((a, v) => a + v.mass, 0)); k++; } if (!s.pop) break; }
  const dead = s.deaths.starved + s.deaths.eaten + s.deaths.aged;
  return { share: sum / ((STEPS - FROM) / 20) * 100, pop: s.pop, placed: s.placed, starved: s.deaths.starved, eaten: s.deaths.eaten, aged: s.deaths.aged, dead };
}

const [mode, a, b] = process.argv.slice(2);
const entries: Entry[] = mode === 'random' ? Array.from({ length: Number(b) - Number(a) }, (_, i) => randomDesign(Number(a) + i))
  : mode === 'samples' ? SAMPLES.map((s) => ({ id: s.name, cells: s.cells })) : JSON.parse(readFileSync(a, 'utf8'));
const seeds = mode === 'random' ? null : (mode === 'samples' ? a : b).split(',').map(Number);
entries.forEach((e, i) => { for (const seed of seeds ?? [7 + (Number(a) + i) % 4]) console.log(JSON.stringify({ ...e, seed, ...run(e, seed) })); });
