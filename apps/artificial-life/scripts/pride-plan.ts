/** 第15回の試行の一覧を作る。node --experimental-strip-types scripts/pride-plan.ts → docs/data/report-15-jobs.json（進めるときは ROUND=15 npm run starter -- run 組の名前） */
import { writeFileSync } from 'node:fs';
import type { Job, Swap } from './starter.ts';

/** カケギツネは全構成で元の7細胞（設計見本のまま）。ヨロイガメは第14回の形のまま */
const KEEP: Swap = { tortoise: 'hgsgh/h^^^h/.gog.' };
/** オオトラの、変更前（第14回）と、輪郭から描いた3案 */
export const TIGERS: Record<string, string> = {
  変更前: 'ffsff/bb^bh/^^^^^/.o...@food',
  案1: 'f.s.f/ffbff/.^b^./^^b^^/..o..',
  案2: 'f.s.f/fffff/.^b^./.^b^./^^b^^/..bo.',
  案3: 'fsf/fbf/^b^/^^^/.b./.o.',
};
/** 輪郭はそのままで、中の細胞だけを入れかえた調整案。1＝四つ足、2＝長い尾、3＝細身 */
export const TUNED: Record<string, string> = {
  '1a': 'f.s.f/fb^bf/.^b^./h^^^h/..o..', '1b': 'f.s.f/fb^bf/.bbb./^^^^^/..o..', '1c': 'f.s.f/fb^bf/.^^^./^^b^^/..o..', '1d': 'f.s.f/b^^^b/.b^b./h^^^h/..o..',
  '2a': 'f.s.f/fb^bf/.b^b./.b^b./h^^^h/..bo.', '3a': 'fsf/f^f/b^b/^^^/.b./.o.',
};
/** 描き直し。顔の前を平らにして口を4つ並べ、くびれた胴と後ろ足・尾を残した輪郭。4＝開いた後ろ足、5＝尾、6＝細い足 */
export const REDRAWN: Record<string, string> = {
  '4': 'ffsff/bb.bb/.^^^./^^.^^/o...h', '5': 'ffsff/bb.bh/.^b^./^^b^^/..o..', '5b': 'ffsff/fb.bf/.^b^./^^b^^/..o..', '6': 'ffsff/^b.b^/.^b^./.^.^./.o.h.',
};
/** 通常起動のシードと、これまで使っていない8つ */
export const SEEDS = [26, 501, 502, 503, 504, 505, 506, 507, 508], FLOCK: [number, number] = [3, 6];
/** 採用したヒツジの初期数（群れの数×1群の体数）。候補の比較では FLOCK を使った */
export const CHOSEN: [number, number] = [4, 6];
/** 採用の確かめだけに使うシード */
export const FRESH = [601, 602, 603, 604, 605, 606, 607, 608];
const grid = (tiger: string, sheep?: [number, number], seeds = SEEDS): Job[] => seeds.map((seed) => ({ seed, steps: 10000, swap: { ...KEEP, tiger }, ...(sheep ? { sheep } : {}) }));
export const sets: Record<string, Job[]> = {
  ...Object.fromEntries(Object.entries(TIGERS).map(([k, t]) => [k, grid(t, FLOCK)])),
  案1感知: grid(`${TIGERS.案1}@food`, FLOCK), 案2感知: grid(`${TIGERS.案2}@food`, FLOCK), 案3感知: grid(`${TIGERS.案3}@food`, FLOCK),
  ...Object.fromEntries(Object.entries({ ...TUNED, ...REDRAWN }).flatMap(([k, t]) => [[k, grid(t, FLOCK)], [`${k}感知`, grid(`${t}@food`, FLOCK)]])),
  // 採用案（4感知）から、ヒツジだけを抜いた組
  羊なし: grid(`${REDRAWN['4']}@food`),
  // ヒツジの初期数だけを変えた組（群れの数×1群の体数）
  ...Object.fromEntries(([[2, 8], [3, 8], [4, 6]] as [number, number][]).map((f) => [`羊${f.join('x')}`, grid(`${REDRAWN['4']}@food`, f)])),
  // 最後の2候補を、選ぶときに使っていない8シードで確かめる組（確4＝4感知＋ヒツジ4×6、確6＝6＋ヒツジ3×6、確羊なし＝4感知でヒツジなし）
  確4: grid(`${REDRAWN['4']}@food`, [4, 6], FRESH), 確6: grid(REDRAWN['6'], FLOCK, FRESH), 確羊なし: grid(`${REDRAWN['4']}@food`, undefined, FRESH),
  // 計測なしで進めて、状態が一致するかを確かめる分
  check: grid(`${REDRAWN['4']}@food`, CHOSEN, [26, 501]),
};
if (process.argv[1]?.endsWith('pride-plan.ts')) writeFileSync('docs/data/report-15-jobs.json', JSON.stringify(sets, null, 1));
