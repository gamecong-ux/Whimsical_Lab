import type { Dna } from '../life/dna.ts';
import { GOAL, type Race } from '../life/solo.ts';
import { findStage } from '../life/stages.ts';
import { cleanDna } from './store.ts';

/** ソロの記録の保存先。通常の世界（biosphere）とは別の場所に置き、互いに書き換えない */
export const SOLO_KEY = 'artificial-life:solo:v1';
/** クリアしたときの設計の写しと、放した場所。steps は挑戦開始からのステップ数 */
export interface ClearRecord { steps: number; dna: Dna; x: number; y: number; count: number }
/** best は1回の挑戦での首位累計の最高。clear は最短のもの */
export interface StageRecord { best: number; clear?: ClearRecord }
export type SoloRecords = Record<string, StageRecord>;

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Loose : {});
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
function cleanClear(raw: unknown): ClearRecord | undefined {
  const o = obj(raw), dna = cleanDna(o.dna);
  return dna && whole(o.steps) && o.steps >= GOAL && whole(o.x) && whole(o.y) && whole(o.count) ? { steps: o.steps, dna, x: o.x, y: o.y, count: o.count } : undefined;
}
/** 読めない部分は捨て、読める面の記録だけを残す */
export function cleanRecords(raw: unknown): SoloRecords {
  return Object.fromEntries(Object.entries(obj(obj(raw).stages)).flatMap(([id, v]): [string, StageRecord][] => {
    if (!findStage(id)) return [];
    const o = obj(v), clear = cleanClear(o.clear), best = clear ? GOAL : whole(o.best) ? Math.min(GOAL, o.best) : 0;
    return [[id, { best, ...(clear ? { clear } : {}) }]];
  }));
}
/** 挑戦の結果を加えた記録を返す。前より悪い結果では、何も消さない */
export function withResult(all: SoloRecords, stage: string, race: Race, dna: Dna, x: number, y: number, count: number): SoloRecords {
  const old = all[stage] ?? { best: 0 }, best = Math.max(old.best, race.total);
  const beat = race.state === 'clear' && (!old.clear || race.end < old.clear.steps);
  const clear = beat ? { steps: race.end, x, y, count, dna: { name: dna.name, color: dna.color, cells: dna.cells.map((c) => ({ ...c })), mine: true } } : old.clear;
  return { ...all, [stage]: { best, ...(clear ? { clear } : {}) } };
}
export function loadRecords(): SoloRecords {
  try { return cleanRecords(JSON.parse(localStorage.getItem(SOLO_KEY) ?? '{}')); } catch { return {}; }
}
/** 保存できたら true */
export function saveRecords(stages: SoloRecords): boolean {
  try { localStorage.setItem(SOLO_KEY, JSON.stringify({ version: 1, stages })); return true; } catch { return false; }
}
