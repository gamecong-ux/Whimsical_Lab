import { FEATURES } from './features.ts';
/** 生命圏の世界の設定。実験室（src/sim）の設定とは別もの。値はすべて暫定。 */
export interface LifeSpec {
  key: string;
  group: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  hint?: string;
  /** 世界を作り直したときに反映する */
  restart?: true;
}
const define = <K extends string>(list: (Omit<LifeSpec, 'key'> & { key: K })[]) => list;

export const LIFE_SPECS = define([
  { key: 'sun', group: '光', label: '光の強さ', value: 0.235, min: 0, max: 0.4, step: 0.005, hint: '光合成細胞1個が、明るい場所で1ステップに得る量' },
  { key: 'shade', group: '光', label: '混み合いの影響', value: 1, min: 0, max: 3, step: 0.05, hint: '大きいほど、密集した植物の光合成が減る' },
  { key: 'soil', group: '光', label: '土の養分の取り合い', value: 13, min: 0, max: 200, step: 1, hint: 'あたりに植物が多いほど、光合成の効率が落ちる。0なら影響なし' },
  { key: 'contrast', group: '光', label: '明暗の差', value: 0.75, min: 0, max: 1, step: 0.05, hint: '0なら、どこも同じ明るさ', restart: true },
  { key: 'upkeep', group: '体', label: '維持費の倍率', value: 0.48, min: 0, max: 5, step: 0.01 },
  { key: 'sizeEconomy', group: '体', label: '大きい体の節約', value: 0.35, min: 0, max: 0.6, step: 0.05, hint: '0なら、維持費は細胞数にそのまま比例する' },
  { key: 'lifespan', group: '体', label: '寿命の目安', value: 2000, min: 100, max: 20000, step: 100, hint: '10細胞の体の平均。大きい体ほど長い' },
  { key: 'thrust', group: '動き', label: '推進力', value: 0.95, min: 0, max: 8, step: 0.05, hint: '速さ＝推進力×運動細胞÷細胞数' },
  { key: 'moveCost', group: '動き', label: '移動の費用', value: 0.006, min: 0, max: 0.2, step: 0.0005, hint: '1細胞を1マス運ぶ費用' },
  { key: 'sight', group: '動き', label: '見える距離', value: 24, min: 2, max: 60, step: 1 },
  { key: 'grazeRest', group: '食事', label: '採餌のあとの休み', value: 21, min: 1, max: 60, step: 1 },
  { key: 'fangRest', group: '食事', label: '捕食のあとの休み', value: 9, min: 1, max: 60, step: 1 },
  { key: 'meatYield', group: '食事', label: '捕食で得られる割合', value: 0.9, min: 0, max: 1, step: 0.05, hint: '1を超えない。残りは失われる' },
  { key: 'plantYield', group: '食事', label: '採餌で得られる割合', value: 0.9, min: 0, max: 1, step: 0.05, hint: '1を超えない。残りは失われる' },
  { key: 'satiety', group: '食事', label: '満腹の目安', value: 1, min: 0.1, max: 1, step: 0.05, hint: 'ためた量がこの割合を超えると、食べるのをやめる' },
  { key: 'specialize', group: '食事', label: '何でも屋の不利', value: 0.4, min: 0, max: 2, step: 0.05, hint: '光合成・採餌・捕食・分解を兼ねるほど、それぞれの効率が落ちる。0なら影響なし' },
  { key: 'scavenge', group: '食事', label: '捕食細胞が死骸から得る割合', value: 0.8, min: 0, max: 1, step: 0.05 },
  { key: 'decay', group: '食事', label: '死骸が消える速さ', value: 0.0014, min: 0, max: 0.1, step: 0.0001 },
  { key: 'birthRest', group: '繁殖', label: '産んだあとの休み', value: 245, min: 1, max: 500, step: 1, hint: '10細胞の体の場合。小さい体ほど短く、外に面した生殖細胞の数で割る' },
  { key: 'kin', group: '繁殖', label: '同じDNAの混み合い', value: 40, min: 0, max: 400, step: 5, hint: '同じDNAが密集するほど、次に産むまでが長くなる。0なら影響なし' },
  { key: 'seedEnergy', group: '繁殖', label: '子に持たせる量', value: 0.17, min: 0.05, max: 1, step: 0.01, hint: '子の体の容量に対する割合' },
  { key: 'eggTime', group: '卵と胎児', label: '卵が1細胞育つ時間', value: 30, min: 1, max: 300, step: 1, hint: '最後の細胞ができてから、かえるまでも同じ長さ' },
  { key: 'eggShell', group: '卵と胎児', label: '卵殻の費用', value: 2, min: 0, max: 20, step: 0.5, hint: '産むときに親が払う。かえるか割れると失われ、栄養にはならない' },
  { key: 'eggHits', group: '卵と胎児', label: '卵が割れる攻撃の回数', value: 2, min: 1, max: 8, step: 1, hint: 'これから産む卵に効く' },
  { key: 'wombTime', group: '卵と胎児', label: '胎児が1細胞育つ時間', value: 20, min: 1, max: 300, step: 1, hint: '親にゆとりがあるときの、いちばん速い場合' },
  { key: 'embryo', group: '卵と胎児', label: '育つ間の維持費', value: 0.5, min: 0, max: 2, step: 0.05, hint: '卵の中や胎内の体の維持費。生まれた体に対する割合' },
  { key: 'broodKeep', group: '卵と胎児', label: '産卵で親に残す量', value: 0.2, min: 0, max: 0.9, step: 0.05, hint: '産卵の支払いのあと、親に残す量。ためられる量に対する割合' },
  { key: 'wombKeep', group: '卵と胎児', label: '妊娠で親に残す量', value: 0.5, min: 0, max: 0.9, step: 0.05, hint: '親の残りがこの割合を超えた分からだけ、妊娠を始め、胎児に払う' },
  { key: 'width', group: '世界', label: '世界の幅', value: 360, min: 64, max: 640, step: 8, restart: true },
  { key: 'height', group: '世界', label: '世界の高さ', value: 224, min: 64, max: 480, step: 8, restart: true },
  { key: 'maxLives', group: '世界', label: '個体数の上限', value: 12000, min: 100, max: 30000, step: 100, hint: '動作を守るための上限。届いたら画面に知らせ、出産だけを止める' },
]);

/** 画面で変えられる設定。卵と胎児の群は、使える版だけ */
export const shownSpecs = () => LIFE_SPECS.filter((s) => FEATURES.brood || s.group !== '卵と胎児');

export type LifeKey = (typeof LIFE_SPECS)[number]['key'];
export type LifeParams = Record<LifeKey, number>;
export const LIFE_DEFAULTS: Readonly<LifeParams> = Object.freeze(Object.fromEntries(LIFE_SPECS.map((s) => [s.key, s.value])) as LifeParams);

export function cleanParams(input: Partial<Record<string, unknown>> = {}): LifeParams {
  return Object.fromEntries(LIFE_SPECS.map((s) => {
    const v = input[s.key];
    if (typeof v !== 'number' || !Number.isFinite(v)) return [s.key, s.value];
    const clamped = Math.min(s.max, Math.max(s.min, v));
    return [s.key, Number.isInteger(s.step) ? Math.round(clamped) : clamped];
  })) as LifeParams;
}
