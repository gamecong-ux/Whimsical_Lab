import { birthOffsets } from '../design.ts';
import { DIRS, type Vec } from '../geometry.ts';
import { addOrganism, capacity, fits, forEachShuffled, worldCell, type Organism, type World } from '../world.ts';

/** 繁殖：余力があり、生殖細胞の正面側（向きなしなら上下左右のどこか）に設計全体が収まるときだけ、1ステップに1体産む。 */
export function reproduction(w: World): void {
  forEachShuffled(w, (parent) => {
    if (w.organisms.size >= w.params.maxPopulation) return;
    const size = w.blueprints[parent.team].length;
    const childEnergy = size * w.params.childEnergyPerCell;
    const cost = childEnergy + size * w.params.birthCostPerCell;
    // 払って0になると死ぬので、必ず残る場合だけ産む
    if (parent.energy < capacity(w, parent) * w.params.birthThreshold || parent.energy <= cost) return;

    const spot = findSpot(w, parent);
    if (!spot) {
      w.stats.teams[parent.team].birthsBlocked++;
      return;
    }
    parent.energy -= cost;
    addOrganism(w, parent.team, spot.x, spot.y, parent.rot, childEnergy);
    w.stats.teams[parent.team].births++;
  });
}

function findSpot(w: World, parent: Organism): Vec | null {
  const blueprint = w.blueprints[parent.team];
  const shape = blueprint.map((c) => worldCell({ x: 0, y: 0, rot: parent.rot }, c));
  if (w.params.omniGonad) {
    // 全部の生殖細胞の4方向を1つの候補にまとめ、特定の細胞や方向を優先しない
    const spots = new Map<string, Vec>();
    for (const cell of parent.cells) {
      if (cell.type !== 'gonad') continue;
      const gonad = worldCell(parent, cell);
      for (const dir of DIRS) for (const s of birthOffsets(shape, gonad, dir)) spots.set(`${s.x},${s.y}`, s);
    }
    return w.rng.shuffle([...spots.values()]).find((s) => fits(w, blueprint, s.x, s.y, parent.rot)) ?? null;
  }
  for (const cell of parent.cells) {
    if (cell.type !== 'gonad') continue;
    const gonad = worldCell(parent, cell);
    for (const spot of w.rng.shuffle(birthOffsets(shape, gonad, gonad.dir))) {
      if (fits(w, blueprint, spot.x, spot.y, parent.rot)) return spot;
    }
  }
  return null;
}
