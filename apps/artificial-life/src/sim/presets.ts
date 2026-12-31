import { lineageOf } from './lineages.ts';
import { PARAM_SPECS, sanitizeParams, type ParamKey, type Params } from './params.ts';

/**
 * ルールの版。世界のルールと数値を、まるごと1組で持つ。
 *
 * 版を足すときの約束
 * - 新しい版は VERSIONS の末尾に足す。確定した版（status: 'final'）の値は、あとから書き換えない。
 * - 値は省略せず全部書く。ほかの版や初期値から計算しない（元を変えたときに、過去の版まで変わるため）。
 * - 版を決めたあとに増えた設定は、params.ts の initial（＝その設定がなかった頃の動き）で補われる。
 * - 確定したら tests/versions.test.ts に、設定と試合結果の記録を足す。
 */
export interface RulePreset {
  id: string;
  name: string;
  note: string;
  kind: 'version' | 'experiment';
  /** provisional は試遊中の暫定版。final にしたあとは変えない。 */
  status: 'final' | 'provisional';
  params: Readonly<Params>;
}

type Values = Partial<Params>;
const make = (kind: RulePreset['kind']) =>
  (id: string, name: string, note: string, status: RulePreset['status'], values: Values): RulePreset =>
    Object.freeze({ id, name, note, kind, status, params: Object.freeze(sanitizeParams(values)) });
const version = make('version');

export const VERSIONS: readonly RulePreset[] = [
  version('v1', 'Ver.1', '最初のルール。全細胞が同じ維持コストで、速さは一定', 'final', {
    upkeepPerCell: 0.05, capacityPerCell: 5, foodEnergy: 4, preyEnergy: 2, initialEnergyRatio: 0.6,
    birthThreshold: 0.7, childEnergyPerCell: 1.5, birthCostPerCell: 0.5, turnChance: 0.05,
    initialFood: 600, foodPerStep: 3, initialPerTeam: 6, maxPopulation: 500, maxSteps: 2000, worldSize: 96,
    mouthUpkeepFactor: 1, massMovement: 0, thrustFactor: 3,
  }),
  version('v2', 'Ver.2', '捕食細胞の維持コストが2.5倍。重さと推進力で速さが決まる', 'final', {
    upkeepPerCell: 0.05, capacityPerCell: 5, foodEnergy: 4, preyEnergy: 2, initialEnergyRatio: 0.6,
    birthThreshold: 0.7, childEnergyPerCell: 1.5, birthCostPerCell: 0.5, turnChance: 0.05,
    initialFood: 600, foodPerStep: 3, initialPerTeam: 6, maxPopulation: 500, maxSteps: 2000, worldSize: 96,
    mouthUpkeepFactor: 2.5, massMovement: 1, thrustFactor: 4,
  }),
  version('v3', 'Ver.3', '速さの上限をなくし、捕食と生殖は上下左右どこでも', 'provisional', {
    upkeepPerCell: 0.05, capacityPerCell: 5, foodEnergy: 4, preyEnergy: 2, initialEnergyRatio: 0.6,
    birthThreshold: 0.7, childEnergyPerCell: 1.5, birthCostPerCell: 0.5, turnChance: 0.05,
    initialFood: 600, foodPerStep: 3, initialPerTeam: 6, maxPopulation: 500, maxSteps: 2000, worldSize: 96,
    mouthUpkeepFactor: 2.5, massMovement: 1, thrustFactor: 4,
    unlimitedSpeed: 1, omniMouth: 1, feedWhileMoving: 1, omniGonad: 1,
  }),
  // 実験Gと同じ値。G を参照せず、ここに全部書く
  version('v4', 'Ver.4', '進んだ距離だけエネルギーを使い、食べた口は次の1ステップを休む', 'final', {
    upkeepPerCell: 0.02, capacityPerCell: 5, foodEnergy: 4, preyEnergy: 2, initialEnergyRatio: 0.6,
    birthThreshold: 0.7, childEnergyPerCell: 1.5, birthCostPerCell: 0.5, turnChance: 0.05,
    initialFood: 600, foodPerStep: 3, initialPerTeam: 6, maxPopulation: 500, maxSteps: 2000, worldSize: 96,
    mouthUpkeepFactor: 2.5, massMovement: 1, thrustFactor: 4,
    unlimitedSpeed: 1, omniMouth: 1, feedWhileMoving: 1, omniGonad: 1,
    moveCostPerCell: 0.04, digestSteps: 1,
  }),
];

/** 版を指定しないときに使う版。 */
export const DEFAULT_VERSION = VERSIONS[0];

const get = (id: string) => VERSIONS.find((v) => v.id === id)!;
/** 版の一部だけを変えた実験用の組。土台の版が確定していれば、こちらも変わらない。暫定の版が土台なら、こちらも暫定。 */
const trial = (id: string, name: string, note: string, base: string, changes: Values) =>
  make('experiment')(id, name, note, get(base).status, { ...get(base).params, ...changes });

export const EXPERIMENTS: readonly RulePreset[] = [
  trial('a', 'A：捕食コストだけ', 'Ver.1に、捕食細胞の維持コスト2.5倍だけを加える', 'v1', { mouthUpkeepFactor: 2.5 }),
  trial('b', 'B：重さと推進力だけ', 'Ver.1に、重さと推進力による速さだけを加える', 'v1', { massMovement: 1, thrustFactor: 4 }),
  trial('c', 'C：速度の上限なしだけ', 'Ver.2から速さの上限だけを外す（移動の途中も食べる）', 'v2', { unlimitedSpeed: 1, feedWhileMoving: 1 }),
  trial('d', 'D：捕食の向きなしだけ', 'Ver.2で、捕食だけを上下左右にする', 'v2', { omniMouth: 1 }),
  trial('e', 'E：生殖の向きなしだけ', 'Ver.2で、生殖だけを上下左右にする', 'v2', { omniGonad: 1 }),
  trial('f', 'F：移動コスト', 'Ver.3で、1マス進むたびに細胞数×0.04を使う。そのぶん維持コストは0.05から0.02へ下げる', 'v3', { moveCostPerCell: 0.04, upkeepPerCell: 0.02 }),
  trial('g', 'G：移動コスト＋消化時間', 'Fに加えて、食べた口は次の1ステップを休む。Ver.4と同じ設定', 'v3', { moveCostPerCell: 0.04, upkeepPerCell: 0.02, digestSteps: 1 }),
  trial('h', 'H：採餌と捕食を分ける', 'Ver.4の口を、餌だけの採餌細胞と、敵だけの捕食細胞に分ける', 'v4', { splitMouth: 1 }),
  trial('i', 'I：防御細胞', 'Ver.4に、2回目の攻撃で壊れる防御細胞を加える', 'v4', { guardHits: 2 }),
  trial('hi', 'H+I：分離＋防御（Ver.5候補）', 'Ver.4に、採餌と捕食の分離と、防御細胞の両方を加える', 'v4', { splitMouth: 1, guardHits: 2 }),
  trial('hi11', 'H+I・捕食の利益11（検証用）', 'H+Iで、敵の細胞から得るエネルギーだけを2から11に上げる。相性の循環を見るための設定', 'v4', { splitMouth: 1, guardHits: 2, preyEnergy: 11 }),
];

/** 役目を終えた実験。消さずに残すが、画面ではふだん隠しておく。 */
const PAST: ReadonlySet<string> = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
export const isPast = (p: RulePreset): boolean => PAST.has(p.id);

export const RULE_PRESETS: readonly RulePreset[] = [...VERSIONS, ...EXPERIMENTS];

/** 以前の呼び名。保存データや計測コマンドで使われていたもの。 */
const ALIASES: Record<string, string> = { ab: 'v2' };

export function findPreset(id: unknown): RulePreset | undefined {
  return typeof id === 'string' ? RULE_PRESETS.find((p) => p.id === (ALIASES[id] ?? id)) : undefined;
}

const KEYS = PARAM_SPECS.map((s) => s.key) as ParamKey[];
const differences = (a: Readonly<Params>, b: Readonly<Params>) => KEYS.filter((k) => a[k] !== b[k]).length;

/** いまの設定がどのプリセットと同じか。1つでも違えば undefined。同じ設定のものが複数あれば（Ver.4 と G）、選んでいた prefer を優先する。 */
export function matchPreset(params: Readonly<Params>, prefer?: RulePreset): RulePreset | undefined {
  if (prefer && differences(prefer.params, params) === 0) return prefer;
  return RULE_PRESETS.find((p) => differences(p.params, params) === 0);
}

/** 土台の記録がない設定に、同じ系統でいちばん近い版を当てる。版がまだない系統では、実験から選ぶ。同じ近さなら古いほう。 */
export function nearestVersion(params: Readonly<Params>): RulePreset {
  const same = (p: RulePreset) => lineageOf(p.params) === lineageOf(params);
  const candidates = VERSIONS.some(same) ? VERSIONS.filter(same) : EXPERIMENTS.filter(same);
  return candidates.reduce((best, v) => (differences(v.params, params) < differences(best.params, params) ? v : best));
}

/** 一覧に出す名前。試遊中の版には「暫定」と添える。 */
export const labelOf = (p: RulePreset): string => (p.status === 'provisional' ? `${p.name}（暫定）` : p.name);

/** 画面に出すルールの名前。手で変えた設定は、どの版を土台にしたかを添える。 */
export function ruleName(params: Readonly<Params>, base: RulePreset): string {
  const found = matchPreset(params, base);
  return found ? labelOf(found) : `カスタム（${base.name}ベース）`;
}
