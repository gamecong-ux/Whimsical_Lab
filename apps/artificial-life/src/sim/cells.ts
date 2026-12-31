/** 細胞の種類。機能そのものは rules/ にあり、ここは一覧と表示名、どのルールで使えるかだけを持つ。 */
export type CellType = 'mouth' | 'motor' | 'gonad' | 'graze' | 'fang' | 'guard';

/** 細胞の使い方を決める設定。省くと Ver.1 と同じ（向きがあり、餌も敵も食べる口を使う）。 */
export interface CellRules {
  omniMouth?: number | boolean;
  omniGonad?: number | boolean;
  /** 1なら、口のかわりに採餌細胞と捕食細胞を使う */
  splitMouth?: number | boolean;
  /** 防御細胞が何回目の攻撃で壊れるか。0なら防御細胞を使わない */
  guardHits?: number;
}

export interface CellSpec {
  type: CellType;
  label: string;
  description: string;
  /** 向きを使わないルールでの説明 */
  anywhere?: string;
  usable(rules: CellRules): boolean;
}

const always = () => true;
const split = (r: CellRules) => Boolean(r.splitMouth);

export const CELL_SPECS: readonly CellSpec[] = [
  { type: 'mouth', label: '捕食', description: '正面1マスの餌か敵の細胞を食べる', anywhere: 'となり（上下左右）の餌か敵の細胞を1つ食べる', usable: (r) => !split(r) },
  { type: 'graze', label: '採餌', description: 'となり（上下左右）の餌を1つ食べる。敵は食べられない', usable: split },
  { type: 'fang', label: '捕食', description: 'となり（上下左右）の敵の細胞を1つ食べる。餌は食べられない', usable: split },
  { type: 'motor', label: '運動', description: '向いている方向へ体を押す', usable: always },
  { type: 'gonad', label: '生殖', description: '正面側の空きに同じ設計の子を産む', anywhere: 'となり（上下左右）の空きに同じ設計の子を産む', usable: always },
  { type: 'guard', label: '防御', description: '何もしないが、決まった回数の攻撃を受けるまで壊れない', usable: (r) => Boolean(r.guardHits) },
];

/** 食べる細胞。1個につき1ステップに1回まで食べ、消化時間も同じように休む。 */
export const isEater = (type: CellType): boolean => type === 'mouth' || type === 'graze' || type === 'fang';

export const usableSpecs = (rules: CellRules): CellSpec[] => CELL_SPECS.filter((s) => s.usable(rules));
export const isUsable = (type: CellType, rules: CellRules): boolean => CELL_SPECS.find((s) => s.type === type)!.usable(rules);

/** 使えない口の名前には、分けたあとの「捕食」と区別できる言い方を使う。 */
export const cellLabel = (type: CellType, rules: CellRules): string =>
  (type === 'mouth' && split(rules) ? '口（兼用）' : CELL_SPECS.find((s) => s.type === type)!.label);
