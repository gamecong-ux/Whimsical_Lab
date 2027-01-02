import { traitsOf, type DnaCell } from './dna.ts';
import { forecast } from './forecast.ts';
import type { LifeParams } from './params.ts';
import { findScenario, startersIn } from './scenarios.ts';
import { dnaOf, tallyCells, type Weights } from './score.ts';

/**
 * 設計画面のグラフに出す6つの指標。棒グラフと六角形は、どちらもこれだけを使う。
 * 値は既存の見積もり（traitsOf・forecast・dnaOf）から取り、0〜10の段階に直して見せる。
 */
export type AxisId = 'dna' | 'breed' | 'endure' | 'speed' | 'size' | 'feed';
export interface Axis {
  id: AxisId; label: string; note: string;
  /** 実際の数字。計算できなければ null。0は0のまま */
  value: number | null;
  /** 0〜10の段階（小数つき）。目盛りを超えると10より大きくなる。計算できなければ null */
  grade: number | null;
  /** null の理由 */
  why: string;
  /** 実際の数字の表示と、狭い所での表示 */
  text: string; short: string;
}
/** 段階が10になる値。全生物で共通。DNA量だけは、数え方ごとに決める（dnaScale） */
export const TOP = { endure: 1500, speed: 0.6, size: 20 };
/** 繁殖しやすさが10と0になる、必要なエネルギー。少ないほど高い。何倍かで効くので、対数で分ける */
export const BREED = { easy: 10, hard: 120 };
/** 食事量が0と10になる量。何倍かで効くので、対数で分ける */
export const FEED = { little: 10, much: 400 };
/** 1口で得られる量の基準。「はじまりの大地」を4つのシードで3,000ステップ進めた平均。世界によらず比べられるように固定する */
export const TYPICAL = { plant: 4, meat: 4.5, corpse: 1.8 };
const LABEL: Record<AxisId, string> = { dna: 'DNA量', breed: '繁殖しやすさ', endure: '餓死しにくさ', speed: '移動速度', size: '体格', feed: '食事量' };
const NOTE: Record<AxisId, string> = {
  dna: '成体1体のDNA量。世界のDNA量は、これと体数で決まる',
  breed: '子を1体産み、大人に育てるまでに必要なエネルギー。少ないほど高い。食べものの見つけやすさや、食べられる危険は含まない',
  endure: '成体が満腹から、何も食べずに歩き続けて、エネルギーが0になるまでの長さ。子はもっと早く餓死する',
  speed: '成体が1ステップに進むマス数の予測。食べものを追うときと逃げるときの速さで、ふだんは8割で歩く',
  size: '成体の細胞数',
  feed: '100ステップ食べ続けたときに得られるエネルギーの目安。採餌・捕食・分解の数と、食べる速さで決まる。光合成は含まない。実際には、食べものを探す時間の分だけ減る',
};
export const AXES = Object.keys(LABEL) as AxisId[];

let scales: { key: string; top: number }[] = [];
/** DNA量の目盛りの端。その数え方での、初期生物の最大より少し上 */
export function dnaScale(w: Weights): number {
  const key = JSON.stringify(w), known = scales.find((s) => s.key === key);
  if (known) return known.top;
  const most = Math.max(...startersIn(findScenario('showcase')).map((d) => dnaOf(tallyCells(d.cells), w))) * 1.15, top = most >= 10 ? Math.round(most) : most || 1;
  scales = [...scales.slice(-7), { key, top }];
  return top;
}

export function axesOf(cells: readonly DnaCell[], p: LifeParams, w: Weights): Axis[] {
  const t = traitsOf(cells, p), f = forecast(cells, p, TYPICAL), feed = f.meals.reduce((sum, m) => sum + m.gain * m.max, 0);
  const empty = cells.length ? '' : '細胞がない', bad = empty || (t.errors.length ? 'このままでは放せない形' : ''), need = f.child ? t.birth + f.child.full : 0;
  const linear = (v: number, top: number) => v / top * 10;
  const all: Record<AxisId, [value: number, grade: number, why: string, text: string, short?: string]> = {
    dna: (() => { const v = dnaOf(tallyCells(cells), w); return [v, linear(v, dnaScale(w)), empty, v.toFixed(2)]; })(),
    breed: [need, need ? Math.max(0, Math.min(10, 10 * Math.log(BREED.hard / need) / Math.log(BREED.hard / BREED.easy))) : 10, bad || (f.child ? '' : '子を産めない'), `必要なエネルギー${need.toFixed(0)}`, `必要${need.toFixed(0)}`],
    endure: [f.adult, linear(f.adult, TOP.endure), bad, `約${Math.round(f.adult).toLocaleString()}ステップ`],
    speed: [t.speed, linear(t.speed, TOP.speed), bad, `${t.speed.toFixed(2)}マス`],
    size: [t.size, linear(t.size, TOP.size), empty, `${t.size}細胞`],
    feed: [feed, feed ? Math.max(0, 10 * Math.log(feed / FEED.little) / Math.log(FEED.much / FEED.little)) : 0, empty, feed ? `100ステップで最大${feed.toFixed(0)}` : '口がない', feed ? `最大${feed.toFixed(0)}` : '口がない'],
  };
  return AXES.map((id) => { const [v, g, why, text, short = text] = all[id]; return { id, label: LABEL[id], note: NOTE[id], value: why ? null : v, grade: why ? null : g, why, text: why ? '—' : text, short: why ? '—' : short }; });
}
export const isOver = (a: Axis): boolean => a.grade !== null && a.grade > 10;
/** 大きく出す段階。0〜10の整数 */
export const gradeText = (a: Axis): string => (a.grade === null ? '—' : isOver(a) ? '10+' : String(Math.round(a.grade)));
/** 比較元からの、段階の変化。小数1桁で同じなら空。どちらかが計算できないときも空 */
export function changeOf(now: Axis, base: Axis | undefined): string {
  if (!base || now.grade === null || base.grade === null) return '';
  const d = (Math.round(now.grade * 10) - Math.round(base.grade * 10)) / 10;
  return d ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}` : '';
}
