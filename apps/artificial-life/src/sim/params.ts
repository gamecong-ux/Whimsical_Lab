import type { LineageId } from './lineages.ts';

/**
 * 調整できる値はここだけに置く。PARAM_SPECS に1行足せば、設定画面にも自動で出る。
 * spec は仕様書の仮値、initial は起動直後の値。
 *
 * あとからルールを足すときの約束：initial は「そのルールがなかった頃と同じ動き」になる値にし、
 * 一度決めた initial は変えない。古い保存データや過去の版に項目がないとき、この値で補うため。
 */
export interface ParamSpec {
  key: string;
  group: string;
  label: string;
  spec: number;
  initial: number;
  min: number;
  max: number;
  step: number;
  /** 数値ではなく選択肢で選ぶ設定。値は並び順の番号。 */
  options?: readonly string[];
  /** この系統だけで意味を持つ設定。ほかの系統の設定画面には出さない。 */
  only?: LineageId;
  /** 系統を決める設定。設定画面には出さず、系統の選択で変える。 */
  fixed?: true;
}

const define = <K extends string>(list: (Omit<ParamSpec, 'key'> & { key: K })[]) => list;

export const PARAM_SPECS = define([
  { key: 'upkeepPerCell', group: 'エネルギー', label: '維持コスト／細胞', spec: 0.05, initial: 0.05, min: 0, max: 1, step: 0.005 },
  { key: 'mouthUpkeepFactor', group: 'エネルギー', label: '捕食細胞の維持コスト倍率', spec: 1, initial: 1, min: 0, max: 20, step: 0.25, only: 'basic' },
  { key: 'grazeUpkeepFactor', group: 'エネルギー', label: '採餌細胞の維持コスト倍率', spec: 2.5, initial: 2.5, min: 0, max: 20, step: 0.25, only: 'ecology' },
  { key: 'fangUpkeepFactor', group: 'エネルギー', label: '捕食細胞の維持コスト倍率', spec: 2.5, initial: 2.5, min: 0, max: 20, step: 0.25, only: 'ecology' },
  { key: 'guardUpkeepFactor', group: 'エネルギー', label: '防御細胞の維持コスト倍率', spec: 1, initial: 1, min: 0, max: 20, step: 0.25 },
  { key: 'capacityPerCell', group: 'エネルギー', label: '容量／細胞', spec: 5, initial: 5, min: 0.5, max: 50, step: 0.5 },
  { key: 'foodEnergy', group: 'エネルギー', label: '餌1個の獲得量', spec: 2, initial: 4, min: 0, max: 50, step: 0.5 },
  { key: 'preyEnergy', group: 'エネルギー', label: '敵細胞1個の獲得量', spec: 2, initial: 2, min: 0, max: 50, step: 0.5 },
  { key: 'initialEnergyRatio', group: 'エネルギー', label: '初期エネルギー（容量比）', spec: 0.6, initial: 0.6, min: 0.05, max: 1, step: 0.05 },
  { key: 'birthThreshold', group: '繁殖', label: '繁殖できる残量（容量比）', spec: 0.7, initial: 0.7, min: 0, max: 1, step: 0.05 },
  { key: 'childEnergyPerCell', group: '繁殖', label: '子の初期エネルギー／細胞', spec: 1.5, initial: 1.5, min: 0.1, max: 20, step: 0.1 },
  { key: 'birthCostPerCell', group: '繁殖', label: '追加の生成費用／細胞', spec: 0.5, initial: 0.5, min: 0, max: 20, step: 0.1 },
  { key: 'massMovement', group: '移動', label: '移動方式', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['固定速度（従来）', '質量・推進力'] },
  { key: 'thrustFactor', group: '移動', label: '推進係数 k', spec: 3, initial: 3, min: 0.5, max: 20, step: 0.5 },
  { key: 'unlimitedSpeed', group: '移動', label: '速度の上限', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['100%（1マス）まで', 'なし'] },
  { key: 'moveCostPerCell', group: '移動', label: '移動コスト／細胞・マス', spec: 0, initial: 0, min: 0, max: 1, step: 0.005 },
  { key: 'turnChance', group: '移動', label: '自発的に回る確率', spec: 0.05, initial: 0.05, min: 0, max: 1, step: 0.01 },
  { key: 'splitMouth', group: '細胞の種類', label: '餌と敵の食べ方', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['1つの口で両方', '採餌と捕食に分ける'], fixed: true },
  { key: 'guardHits', group: '細胞の種類', label: '防御細胞の耐久値（0は使わない）', spec: 0, initial: 0, min: 0, max: 20, step: 1 },
  { key: 'digestSteps', group: '捕食', label: '消化時間（ステップ）', spec: 0, initial: 0, min: 0, max: 100, step: 1 },
  { key: 'omniMouth', group: '捕食・生殖の向き', label: '捕食の向き', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['矢印の1方向', '上下左右'] },
  { key: 'feedWhileMoving', group: '捕食・生殖の向き', label: '捕食のタイミング', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['移動の前だけ', '移動の途中も'] },
  { key: 'omniGonad', group: '捕食・生殖の向き', label: '生殖の向き', spec: 0, initial: 0, min: 0, max: 1, step: 1, options: ['矢印の1方向', '上下左右'] },
  { key: 'initialFood', group: '餌', label: '最初の餌の数', spec: 300, initial: 600, min: 0, max: 9000, step: 50 },
  { key: 'foodPerStep', group: '餌', label: '1ステップに増える餌', spec: 3, initial: 3, min: 0, max: 200, step: 0.5 },
  { key: 'initialPerTeam', group: '試合', label: '各チームの初期個体数', spec: 3, initial: 6, min: 1, max: 100, step: 1 },
  { key: 'maxPopulation', group: '試合', label: '総個体数の上限', spec: 500, initial: 500, min: 2, max: 2000, step: 10 },
  { key: 'maxSteps', group: '試合', label: '試合の長さ（ステップ）', spec: 2000, initial: 2000, min: 10, max: 20000, step: 100 },
  { key: 'worldSize', group: '試合', label: 'フィールドの一辺', spec: 96, initial: 96, min: 16, max: 160, step: 8 },
]);

export type ParamKey = (typeof PARAM_SPECS)[number]['key'];
export type Params = Record<ParamKey, number>;

const INTEGER_KEYS: ReadonlySet<ParamKey> = new Set<ParamKey>([
  'splitMouth', 'guardHits', 'digestSteps', 'massMovement', 'unlimitedSpeed', 'omniMouth', 'feedWhileMoving', 'omniGonad', 'initialFood', 'initialPerTeam', 'maxPopulation', 'maxSteps', 'worldSize',
]);

const pick = (field: 'spec' | 'initial') =>
  Object.fromEntries(PARAM_SPECS.map((s) => [s.key, s[field]])) as Params;

export const SPEC_PARAMS: Readonly<Params> = pick('spec');
export const DEFAULT_PARAMS: Readonly<Params> = pick('initial');

/** 範囲外・数字でない値を直す（画面入力と保存データの両方で使う）。 */
export function sanitizeParam(key: ParamKey, value: unknown): number {
  const spec = PARAM_SPECS.find((s) => s.key === key)!;
  if (typeof value !== 'number' || !Number.isFinite(value)) return spec.initial;
  const clamped = Math.min(spec.max, Math.max(spec.min, value));
  return INTEGER_KEYS.has(key) ? Math.round(clamped) : clamped;
}

export function sanitizeParams(input: Partial<Record<string, unknown>>): Params {
  return Object.fromEntries(
    PARAM_SPECS.map((s) => [s.key, sanitizeParam(s.key, input[s.key])]),
  ) as Params;
}
