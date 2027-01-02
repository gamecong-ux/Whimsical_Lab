import { isEater, type CellRules } from './cells.ts';
import type { Design } from './design.ts';

/**
 * ルールの系統。食べる細胞の種類が同じルールをまとめたもの。
 * 同じ系統の中では設計をそのまま使い回せる。設計を作り直さないと使えない変更をするときだけ、系統を足す。
 * 数値や動きだけの変更は、同じ系統の中で版（presets.ts）を進める。版の番号は、系統をまたいで通しにする。
 */
export type LineageId = 'basic' | 'ecology';

export interface Lineage {
  id: LineageId;
  name: string;
  note: string;
  /** 初めて開いたときのルール（presets.ts の id）と、両チームの設計（samples.ts の id） */
  rule: string;
  samples: readonly [string, string];
}

export const LINEAGES: readonly Lineage[] = [
  { id: 'basic', name: '基本', note: '1種類の口で、餌も敵も食べる', rule: 'v1', samples: ['hunter', 'fortress'] },
  { id: 'ecology', name: '生態系', note: '餌を食べる採餌細胞と、敵を食べる捕食細胞に分かれる', rule: 'hi', samples: ['nibbler', 'omnivore'] },
];

export const findLineage = (id: LineageId): Lineage => LINEAGES.find((l) => l.id === id)!;

/** 系統は設定から決まる。別に記録すると、設定と食い違うことがあるため。 */
export const lineageOf = (rules: CellRules): LineageId => (rules.splitMouth ? 'ecology' : 'basic');

/** 食べる細胞が、すべてその系統のものか。食べる細胞のない設計は、どの系統でも使える。 */
export const fitsLineage = (design: Design, id: LineageId): boolean =>
  design.every((c) => !isEater(c.type) || (c.type === 'mouth') === (id === 'basic'));
