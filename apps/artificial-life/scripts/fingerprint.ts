/**
 * 世界の状態を、続きに影響する値まるごとで要約する（位置・エネルギー・出生・死亡・乱数・DNA量）。
 * 法則を変える前と後で比べるためのもの。例：node --experimental-strip-types scripts/fingerprint.ts showcase-13 26 3000（oldは11種、showcase-13は第13回までの14種、showcaseは今の世界）
 * 4つ目に always／hungry／food を付けると、その運動条件のカケギツネとハネムシを100ステップ後に足す
 */
import { createHash } from 'node:crypto';
import { FEATURES } from '../src/life/features.ts';
import { cleanParams } from '../src/life/params.ts';
import { buildWorld, findScenario, OLD_SHOWCASE, SHOWCASE_13 } from '../src/life/scenarios.ts';
import { DEFAULT_WEIGHTS, dnaOf } from '../src/life/score.ts';
import type { MoveRule } from '../src/life/dna.ts';
import { findSample } from '../src/life/samples.ts';
import { place, stepWorld, type LifeWorld } from '../src/life/world.ts';

export const fingerprint = (w: LifeWorld): string => createHash('sha256').update(JSON.stringify([w.tick, (w.rng as unknown as { state: number }).state, w.nextId, w.ledger,
  w.species.map((s) => [s.name, s.pop, s.mass, s.peak, s.births, s.placed, s.deaths, s.gained, dnaOf(s.tally, DEFAULT_WEIGHTS), s.history.pop]),
  w.list.map((l) => [l.id, l.dna, l.x, l.y, l.dir, l.energy, l.progress, [...l.hp], [...l.ready], l.born, l.dies, l.nextBirth])])).digest('hex').slice(0, 16);

if (process.argv[1]?.endsWith('fingerprint.ts')) {
  FEATURES.moves = true;
  const [id, seed, steps, move] = process.argv.slice(2), sc = id === 'old' ? OLD_SHOWCASE : id === 'showcase-13' ? SHOWCASE_13 : findScenario(id), w = buildWorld(sc, cleanParams(sc.params), Number(seed)), out: string[] = [];
  for (let i = 1; i <= Number(steps); i++) {
    stepWorld(w);
    if (move && i === 100) for (const s of ['fox', 'hopper']) place(w, { name: `${move}${s}`, color: '#ffffff', cells: findSample(s).cells, move: move as MoveRule }, 180, 112, 20, 30);
    if (i % 1000 === 0) out.push(fingerprint(w));
  }
  console.log(JSON.stringify([id, Number(seed), ...(move ? [move] : []), out]));
}
