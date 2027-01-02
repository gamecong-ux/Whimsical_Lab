/** 第14回の試行の一覧を作る。node --experimental-strip-types scripts/starter-plan.ts → docs/data/report-14-jobs.json */
import { writeFileSync } from 'node:fs';
import { JOBS_FILE, type Job, type Swap } from './starter.ts';
import { bears, foxes, tortoises } from './starter-pool.ts';

export const M1 = 's.f/f^f/.^./.o.', L1 = 'ffsff/bb^bh/^^^^^/.o.o.@food';
export const B: Swap = { fox: M1, tiger: L1 };
/** 探索に使うシードと、最後の比較だけに使うシード。26は通常起動のシード */
export const TRY = [101, 102, 103, 104, 105, 106, 107, 108];
const FOXES = ['sof/^^f@food', '.s./f^f/.^./.o.', 'bbfsf/..^^^/..^o^', 'fsf/^o^', 'fsf./^^^^/.o..', 'f/s/^/o', 'f./^s/o.', 's.f/f^f/.^./.o.@food', 'fs^/f^o/.^.', 'fsf/^^^/o.o', 'hf/s^/^o', 'fsf/^^^/.o.@food'];
/** 今の形と、1〜2か所だけ変えた形 */
const NOW = '.gsg./hgbgh/h^o^h/b^.^b', TURTLES = [NOW, '.gsg./hgbgh/h^^^h/b^o^b', '.gsg./hgbgh/h^^^h/^^o^^', '.gsg./hgbgh/h^^^h/.^o^.', 'hgsgh/hgbgh/.^o^./.^.^.', `${NOW}@food`];
const M2 = 'bbfsf/..^^^/..^o^', L2 = 's.f.f/^ffbf/^^f^o/.b^^.';
/** L1を少し控えめにした形。生殖を1つに、運動を減らす、口を減らす */
const TIGERS = ['ffsff/bb^bh/^^^^^/.o...@food', 'ffsff/bb^bh/.^^^./.o.o.@food', 'f.s.f/fb^bh/^^^^^/.o...@food', `${L2}`, 'ffsff/bb^bh/^^^^^/.o.o.'];
/** ヨロイガメの二次。大きく見えるもの（12細胞以上、左右対称）を残した */
const TURTLES2 = ['hgsgh/h^^^h/.gog.', 'hgsgh/.h^h./.^h^./go^og', 'hsgsh/.^h^./.^g^./h^o^h', '.hsh./^^h^^/bhghb/.gog.', 'sgs/hhh/g^g/^o^', 'hsh/^h^/ghg/o^o', 'hsh/g^g/h^h/^o^', '.gsg./hgbgh/h^^^h/.^o^.'];
/** 肉食2種の組み合わせを、探索で使っていないシードで確かめ直す */
const TRY2 = [109, 110, 111, 112, 113, 114, 115, 116], FOXES2 = ['fsf/.o./^^^/^fb', 'f.f/f^f/o^./h^s', 'f.f/soh/^^.', 'fsf/o^^/.^./^^h', M2], TIGERS2 = [L1, TIGERS[0], TIGERS[2]];
/** 組み合わせの候補。最後の比較の前に、探索のシードで30,000まで見る */
const F = 'fsf/o^^/.^./^^h', T = TIGERS[0], H = 'hgsgh/h^^^h/.gog.', H2 = '.hsh./^^h^^/bhghb/.gog.';
/** カケギツネの詰め。最良案の1〜2か所違いと、ここまでの上位。オオトラとヨロイガメは採用候補に固定 */
const TRY3 = [201, 202, 203, 204, 205, 206, 207, 208], FOXES3 = [F, 'fsf/o^^/.^./^^b', 'fsf/o^^/.^./^^s', 'fsf/o^^/.^./^^f', 'fsf/o^^/.^./b^h', 'fsf/o^^/.^b/^^h', 'fsf/o^^/b^./^^h', 'fsf/o^^/b^^/^^h', 'fsf/o^^/^^^/h^.', 'fsf/o^^/f^./^^h', 'fsf/o^^/.^^/.h.', 'sff/o^^/.^./^^h', 'fff/o^^/.^./^^s', 'f.f/o^^/.^./^^s', 'fsf/^^^/o^b', 'fsf/o^^/.^h', M1, M2, 'fsf/.o./^^^/^fb', 'f.f/f^f/o^./h^s', 'f.s/^^^/f^f/ofo', '.f./ofs/.^./h^.'];
/** 最後の比較。A＝変更前、B＝指示書の肉食2種（M1＋L1）、B2＝採用候補の肉食2種だけ、C＝採用候補。シードは、ここで初めて使う24個と、通常起動の26 */
export const C: Swap = { fox: 'fsf/o^^/f^./^^h', tiger: T, tortoise: H }, B2: Swap = { fox: C.fox, tiger: C.tiger }, D: Swap = { ...C, bear: 'gsf/r^f/hh^/ro^' }, ARMS: Record<string, Swap> = { A: {}, B, B2, C };
export const FINAL = Array.from({ length: 24 }, (_, i) => 121 + i), NORMAL = 26;
/** ザッショクを変えるかどうかを決める、2回目の比較だけに使うシード。A・C・Dを、もう一度そろえて比べる */
export const FINAL2 = Array.from({ length: 24 }, (_, i) => 301 + i), ARMS2: Record<string, Swap> = { A: {}, C, D };
export const E: Swap = { ...C, tortoise: H2 };
/** 4回目：EはCの欠点を比較1・2で見てから選んだので、一度も使っていないシードで、A・C・Eを確かめ直す。
 * 結果を見る前に決めた基準：Aより、5,000と10,000の両方で肉食2種の共存とヨロイガメの定着が増える。
 * Cより、30,000でシダが残る世界が増え、肉食2種の共存（5,000と10,000の合計）が3世界以上は減らない */
export const FINAL3 = Array.from({ length: 24 }, (_, i) => 401 + i), ARMS4: Record<string, Swap> = { A: {}, C, E };
/** 素朴な自作。口2・感覚1・運動2・貯蔵1・生殖1の、草食と純肉食。時刻3,000に8体ずつ2か所へ放す */
export const NAIVE = { 草食: 'gsg/^b^/.o.', 純肉食: 'fsf/^b^/.o.' };
const grid = (swaps: Swap[], seeds: number[], steps: number): Job[] => swaps.flatMap((swap) => seeds.map((seed) => ({ seed, steps, swap })));
export const sets: Record<string, Job[]> = {
  a0: grid([{}], [26], 30000),
  a: grid([{}, B, { fox: M1 }, { tiger: L1 }], TRY, 30000),
  // カケギツネ：オオトラはL1に固定し、形だけを変える
  f1: grid(FOXES.map((fox) => ({ tiger: L1, fox })), TRY.slice(0, 6), 10000),
  f2: grid(foxes(64).map((fox) => ({ tiger: L1, fox })), TRY.slice(0, 3), 8000),
  // オオトラを控えめにしたら、カケギツネが残れるか
  g1: grid(TIGERS.flatMap((tiger) => [M1, M2].map((fox) => ({ tiger, fox }))), TRY.slice(0, 6), 10000),
  // ヨロイガメ：同じくL1の世界で、左右対称の形を広く試す
  g2: grid(FOXES2.flatMap((fox) => TIGERS2.map((tiger) => ({ tiger, fox }))), TRY2, 10000),
  m: grid([{ fox: F, tiger: T }, { fox: F, tiger: T, tortoise: H }, { fox: F, tiger: T, tortoise: H2 }], TRY, 30000),
  f3: grid(FOXES3.map((fox) => ({ fox, tiger: T, tortoise: H })), TRY3, 7000),
  f4: grid([F, 'fsf/o^^/f^./^^h', 'fsf/o^^/.^./b^h'].map((fox) => ({ fox, tiger: T, tortoise: H })), TRY2, 10000),
  m2: grid(['fsf/o^^/f^./^^h', 'fsf/o^^/.^./b^h'].map((fox) => ({ fox, tiger: T, tortoise: H })), TRY, 30000),
  ...Object.fromEntries(Object.entries(ARMS).map(([k, swap]) => [`z${k}`, grid([swap], [...FINAL, NORMAL], 30000)])),
  ...Object.fromEntries(Object.entries(ARMS2).map(([k, swap]) => [`y${k}`, grid([swap], [...FINAL2, NORMAL], 30000)])),
  // 3回目：Cのヨロイガメがシダを減らしたので、控えめな形を、比較1・2と同じシードで比べる
  xE: grid([E], [...FINAL, ...FINAL2, NORMAL], 30000),
  ...Object.fromEntries(Object.entries(ARMS4).map(([k, swap]) => [`w${k}`, grid([swap], FINAL3, 30000)])),
  // 計測なしで進めて、状態が一致するかを確かめる分
  check: [...grid([{}, C], [26, 121, 301], 30000), { seed: 121, steps: 10000, swap: C, mine: { rows: NAIVE.純肉食, at: 3000, each: 8, places: 2 } }],
  p: Object.values(NAIVE).flatMap((rows) => [{}, C, E].flatMap((swap) => [...FINAL.slice(0, 11), NORMAL].map((seed) => ({ seed, steps: 10000, swap, mine: { rows, at: 3000, each: 8, places: 2 } })))),
  // ザッショク：最初の最終比較で減ったので、ほかの3種を採用案に固定して探す
  b1: grid(['gsf/^b^/ro^', 'gsf/^b^/ro^@food', 'gsf/^h^/ro^', 'gsf/hbh/^r^/^o^', 'gsf/^b^/ro^/hhh', ...bears(60)].map((bear) => ({ ...C, bear })), TRY.slice(0, 3), 6000),
  b2: grid(['gsf/^b^/ro^', 'fsg/h^^/.or', 'fsh/ohg/^^^/h^r', 'rsf/.o^/g^^', 'gsf/r^f/hh^/ro^', 'rsf/hh^/^og'].map((bear) => ({ ...C, bear })), TRY2, 10000),
  t2: grid(TURTLES2.map((tortoise) => ({ tiger: L1, tortoise })), TRY.slice(2, 8), 10000),
  t1: grid([...TURTLES, ...tortoises(90)].map((tortoise) => ({ tiger: L1, tortoise })), TRY.slice(0, 2), 5000),
};
if (process.argv[1]?.endsWith('starter-plan.ts')) writeFileSync(JOBS_FILE, JSON.stringify(sets));
