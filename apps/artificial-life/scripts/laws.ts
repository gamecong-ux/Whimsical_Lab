import type { Lab } from '../src/life/world.ts';

/** 比較実験だけの法則。1つの案につき1か所だけ変える。ゲームの設定と保存には入らない。 */
export const LAWS: Record<string, { name: string; lab: Lab }> = {
  S0: { name: '現行', lab: {} },
  S1: { name: '殻の維持費を0.002→0.02（運動細胞と同じ）', lab: { shellUpkeep: 0.02 } },
  S2: { name: '殻が3回目の攻撃で壊れる', lab: { shellHits: 3 } },
  S3: { name: '殻が2回目の攻撃で壊れる', lab: { shellHits: 2 } },
  S4: { name: '身代わりの1回で、殻の耐久が2減る', lab: { guardLoss: 2 } },
  S5: { name: '身代わりをしない（殻自身の耐久は4回のまま）', lab: { guardLoss: 0 } },
  M1: { name: '捕食細胞が動物から得る量を1.5倍', lab: { meatGain: 1.5 } },
  M2: { name: '捕食細胞が動物から得る量を2倍', lab: { meatGain: 2 } },
  M3: { name: '捕食細胞が消化で休む間、維持費を半分', lab: { digestUpkeep: 0.5 } },
  M4: { name: '捕食の休みを2倍（9→18）、得る量も2倍', lab: { meatRest: 2, meatGain: 2 } },
  L1: { name: '泳ぐ植物も、養分の取り合いに数える', lab: { soilAll: true } },
};
