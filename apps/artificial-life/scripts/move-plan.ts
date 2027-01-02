/** 第16回の試行の一覧を作る。node --experimental-strip-types scripts/move-plan.ts → docs/data/report-16-jobs.json（進めるときは ROUND=16 npm run starter -- run A B） */
import { writeFileSync } from 'node:fs';
import { CHOSEN, FRESH, REDRAWN, SEEDS } from './pride-plan.ts';
import type { Job } from './starter.ts';

/** 第15回で使った17シード。26は通常の開始 */
export const ALL_SEEDS = [...SEEDS, ...FRESH];
const grid = (tiger: string): Job[] => ALL_SEEDS.map((seed) => ({ seed, steps: 10000, swap: { tortoise: 'hgsgh/h^^^h/.gog.', tiger }, sheep: CHOSEN }));
/** A＝第15回のまま（オオトラだけ食料感知時）、B＝全種が常時移動。違うのは、この1点だけ */
export const sets: Record<string, Job[]> = { A: grid(`${REDRAWN['4']}@food`), B: grid(REDRAWN['4']) };
if (process.argv[1]?.endsWith('move-plan.ts')) writeFileSync('docs/data/report-16-jobs.json', JSON.stringify(sets, null, 1));
