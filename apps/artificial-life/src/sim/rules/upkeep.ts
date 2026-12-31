import type { CellType } from '../cells.ts';
import type { Params } from '../params.ts';
import { forEachShuffled, removeOrganism, type World } from '../world.ts';

/** 種類ごとの維持コストの倍率。 */
export function upkeepFactor(type: CellType, params: Readonly<Params>): number {
  switch (type) {
    case 'mouth': return params.mouthUpkeepFactor;
    case 'graze': return params.grazeUpkeepFactor;
    case 'fang': return params.fangUpkeepFactor;
    case 'guard': return params.guardUpkeepFactor;
    default: return 1;
  }
}

/** 1ステップの維持コスト。現存する細胞の合計で、食べる細胞と防御細胞に倍率がかかる。 */
export function upkeepOf(cells: readonly { type: CellType }[], params: Readonly<Params>): number {
  let weight = 0;
  for (const c of cells) weight += upkeepFactor(c.type, params);
  return weight * params.upkeepPerCell;
}

/** 維持：維持コストのぶんエネルギーを減らし、0以下なら死ぬ。 */
export function upkeep(w: World): void {
  forEachShuffled(w, (o) => {
    o.energy -= upkeepOf(o.cells, w.params);
    if (o.energy <= 0) removeOrganism(w, o, 'starved');
  });
}
