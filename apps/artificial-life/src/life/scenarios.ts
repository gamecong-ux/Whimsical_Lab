import type { Dna } from './dna.ts';
import { cleanParams, type LifeParams } from './params.ts';
import { findSample } from './samples.ts';
import { createWorld, place, stepWorld, type LifeWorld } from './world.ts';

/** はじめに置く群れ。数と散らばりだけを決め、能力には手を加えない。 */
export interface Herd { id: string; groups: number; each: number; radius: number }
export interface Scenario {
  id: string; name: string; note: string; seed: number;
  params: Partial<LifeParams>;
  herds: readonly Herd[];
  /** 先に進めておくステップ数（植物が広がるまで） */
  lead?: { herds: readonly Herd[]; steps: number };
}
const herd = (id: string, groups: number, each: number, radius: number): Herd => ({ id, groups, each, radius });
const PLANTS = [herd('moss', 16, 12, 12), herd('fern', 14, 10, 14), herd('bramble', 8, 8, 12)];

export const SCENARIOS: readonly Scenario[] = [
  { id: 'showcase', name: 'はじまりの大地', note: '植物・草食・肉食・分解者が、最初からそろった世界', seed: 20, params: {}, lead: { herds: PLANTS, steps: 260 },
    herds: [herd('mite', 9, 12, 10), herd('hopper', 8, 10, 10), herd('tortoise', 6, 5, 14), herd('fox', 5, 5, 10), herd('tiger', 4, 4, 14), herd('trap', 3, 4, 10), herd('beetle', 4, 6, 12), herd('bear', 2, 4, 10)] },
  { id: 'meadow', name: '草原', note: '植物だけが広がる世界。自分の草食を放すのに向く', seed: 3, params: {}, herds: [], lead: { herds: PLANTS, steps: 400 } },
  { id: 'twilight', name: '薄明かりの森', note: '暗い場所が多く、植物が島のように分かれる', seed: 12, params: { sun: 0.26, contrast: 0.95 }, lead: { herds: PLANTS, steps: 300 },
    herds: [herd('mite', 4, 8, 10), herd('hopper', 5, 6, 10), herd('tortoise', 3, 4, 14), herd('fox', 2, 4, 10), herd('beetle', 4, 6, 12)] },
  { id: 'empty', name: 'なにもない世界', note: '自分で一から生態系を作る', seed: 1, params: {}, herds: [] },
];
export const findScenario = (id: unknown): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

export function buildWorld(scenario: Scenario, params: LifeParams, seed: number, dnaOf: (id: string) => Dna = findSample): LifeWorld {
  const w = createWorld(cleanParams(params), seed);
  const put = (herds: readonly Herd[]) => {
    for (const h of herds) for (let g = 0; g < h.groups; g++) {
      place(w, dnaOf(h.id), 12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24), h.each, h.radius);
    }
  };
  if (scenario.lead) {
    put(scenario.lead.herds);
    for (let i = 0; i < scenario.lead.steps; i++) stepWorld(w);
  }
  put(scenario.herds);
  w.events.length = 0;
  return w;
}
