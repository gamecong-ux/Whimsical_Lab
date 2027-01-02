import type { Dna } from './dna.ts';
import { FEATURES } from './features.ts';
import { cleanParams, type LifeParams } from './params.ts';
import { draw, findSample } from './samples.ts';
import { createWorld, place, stepWorld, type Lab, type LifeWorld } from './world.ts';

/** はじめに置く群れ。数と散らばりだけを決め、能力には手を加えない。 */
export interface Herd { id: string; groups: number; each: number; radius: number }
export interface Scenario {
  id: string; name: string; note: string; seed: number;
  params: Partial<LifeParams>;
  herds: readonly Herd[];
  /** 先に進めておくステップ数（植物が広がるまで） */
  lead?: { herds: readonly Herd[]; steps: number };
  /** この世界の初期生物だけに使う設計。形と動く条件だけなら、名前と色は見本のまま。省いた種は設計見本のまま */
  starters?: Readonly<Record<string, Dna | Pick<Dna, 'cells' | 'move'>>>;
}
/** その世界に、はじめに置く生物の設計 */
export const starterOf = (scenario: Scenario) => (id: string): Dna => ({ ...findSample(id), ...scenario.starters?.[id] });
/** その世界の初期生物を、1種1件で、置く順に並べたもの */
export const startersIn = (scenario: Scenario): Dna[] => [...new Set([...(scenario.lead?.herds ?? []), ...scenario.herds].map((v) => v.id))].map((id) => { const { name, color, cells } = starterOf(scenario)(id); return { name, color, cells }; });
const herd = (id: string, groups: number, each: number, radius: number): Herd => ({ id, groups, each, radius });
const PLANTS = [herd('moss', 16, 12, 12), herd('fern', 14, 10, 14), herd('bramble', 8, 8, 12)];

const FIRST = [herd('mite', 9, 12, 10), herd('hopper', 8, 10, 10), herd('tortoise', 6, 5, 14), herd('fox', 5, 5, 10), herd('tiger', 4, 4, 14), herd('trap', 3, 4, 10), herd('beetle', 4, 6, 12), herd('bear', 2, 4, 10)];
/** 第10回までの「はじまりの大地」（11種）。過去の調査と記録を再現するために残す。画面には出さない */
export const OLD_SHOWCASE: Scenario = { id: 'showcase-10', name: 'はじまりの大地（11種）', note: '', seed: 20, params: {}, lead: { herds: PLANTS, steps: 260 }, herds: FIRST };

/** 第11回の観察用の世界。通常版では選べない */
export const NURSERY: Scenario = { id: 'nursery', name: '子育ての観察', note: '直接出生・卵生・胎生の同じ肉食を、獲物の多い小さな世界で見比べる。費用とルールはふだんと同じ', seed: 20, params: { width: 200, height: 128, contrast: 0.3 }, lead: { herds: [herd('moss', 12, 12, 12), herd('fern', 8, 8, 14)], steps: 260 },
  herds: [herd('hopper', 8, 12, 12), herd('mite', 8, 12, 12), herd('fox-direct', 2, 4, 9), herd('fox-egg', 2, 4, 9), herd('fox-womb', 2, 4, 9)] };

/** 第14回の初期生物。過去の比較を再現するために残す */
const STARTERS_14: Scenario['starters'] = {
  fox: { cells: draw('fsf', 'o^^', 'f^.', '^^h') },
  tiger: { cells: draw('ffsff', 'bb^bh', '^^^^^', '.o...'), move: 'food' },
  tortoise: { cells: draw('hgsgh', 'h^^^h', '.gog.') },
};
/** 第15回で加えた、プレイヤー考案の殻付きの草食。設計見本の一覧には入れない */
export const SHEEP: Dna = { name: 'ヒツジ', color: '#bfe9ff', cells: draw('hgh', 'g^g', '.o.') };
/** 「はじまりの大地」だけの初期生物。設計見本（samples.ts）と、ほかの世界は変えない。カケギツネは見本（元の7細胞）のまま */
const STARTERS: Scenario['starters'] = {
  tiger: { cells: draw('ffsff', 'bb.bb', '.^^^.', '^^.^^', 'o...h') },
  tortoise: STARTERS_14!.tortoise,
  sheep: SHEEP,
};
const SHOWCASE: Scenario = { id: 'showcase', name: 'はじまりの大地', note: '植物・草食・肉食・分解者が、最初からそろった世界', seed: 26, params: {}, lead: { herds: PLANTS, steps: 260 },
  herds: [...FIRST, herd('mushroom', 6, 4, 12), herd('antlion', 6, 3, 12), herd('scarab', 6, 5, 12), herd('sheep', 4, 6, 10)], starters: STARTERS };
/** 第14回の「はじまりの大地」。比較用で、画面には出さない */
export const SHOWCASE_14: Scenario = { ...SHOWCASE, id: 'showcase-14', herds: SHOWCASE.herds.filter((h) => h.id !== 'sheep'), starters: STARTERS_14 };
/** 第13回までの「はじまりの大地」（14種とも設計見本のまま）。過去の調査を再現するために残す。画面には出さない */
export const SHOWCASE_13: Scenario = { ...SHOWCASE_14, id: 'showcase-13', starters: undefined };

export const SCENARIOS: readonly Scenario[] = [
  SHOWCASE,
  { id: 'meadow', name: '草原', note: '植物だけが広がる世界。自分の草食を放すのに向く', seed: 3, params: {}, herds: [], lead: { herds: PLANTS, steps: 400 } },
  { id: 'twilight', name: '薄明かりの森', note: '暗い場所が多く、植物が島のように分かれる', seed: 12, params: { sun: 0.26, contrast: 0.95 }, lead: { herds: PLANTS, steps: 300 },
    herds: [herd('mite', 4, 8, 10), herd('hopper', 5, 6, 10), herd('tortoise', 3, 4, 14), herd('fox', 2, 4, 10), herd('beetle', 4, 6, 12)] },
  { id: 'empty', name: 'なにもない世界', note: '自分で一から生態系を作る', seed: 1, params: {}, herds: [] },
];
export const findScenario = (id: unknown): Scenario => (FEATURES.brood ? [...SCENARIOS, NURSERY] : SCENARIOS).find((s) => s.id === id) ?? SCENARIOS[0];

export function buildWorld(scenario: Scenario, params: LifeParams, seed: number, dnaOf: (id: string) => Dna = starterOf(scenario), lab?: Lab): LifeWorld {
  const w = createWorld(cleanParams(params), seed);
  if (lab) w.lab = lab;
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
