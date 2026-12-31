import type { Design } from '../src/sim/design.ts';
import { SPEC_PARAMS, type Params } from '../src/sim/params.ts';
import { parseDesign } from '../src/sim/samples.ts';
import { createEmptyWorld, indexOf, type World } from '../src/sim/world.ts';

export const d = (...rows: string[]): Design => parseDesign(rows, 0, 0);

/** 調整後の初期値に左右されないよう、仕様書の値を土台に、自発回転と餌を止めた世界を作る。 */
export function arena(a: Design, b: Design = a, params: Partial<Params> = {}): World {
  return createEmptyWorld([a, b], { ...SPEC_PARAMS, worldSize: 16, turnChance: 0, foodPerStep: 0, ...params }, 1);
}

export function putFood(w: World, x: number, y: number): void {
  w.food[indexOf(w, x, y)] = 1;
  w.foodCount++;
}
