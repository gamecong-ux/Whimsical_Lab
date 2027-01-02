import type { CellType } from './cells.ts';
import type { DesignCell } from './design.ts';
import type { Dir } from './geometry.ts';

export interface Sample {
  id: string;
  name: string;
  note: string;
  cells: DesignCell[];
}

const TYPES: Record<string, CellType> = { m: 'mouth', v: 'motor', g: 'gonad', e: 'graze', k: 'fang', d: 'guard' };
export const LETTER = Object.fromEntries(Object.entries(TYPES).map(([letter, type]) => [type, letter])) as Record<CellType, string>;
const DIRS: Record<string, Dir> = { '^': 0, '>': 1, v: 2, '<': 3 };

/** 「m^ .. g>」のように、種類（m=捕食 v=運動 g=生殖 e=採餌 k=捕食（分けたもの） d=防御）と向き（^ > v <）を2文字で書く。 */
export function parseDesign(rows: string[], left = 2, top = 2): DesignCell[] {
  return rows.flatMap((row, y) =>
    row.trim().split(/\s+/).flatMap((token, x) =>
      token === '..' ? [] : [{ x: x + left, y: y + top, type: TYPES[token[0]], dir: DIRS[token[1]] }],
    ),
  );
}

const sample = (id: string, name: string, note: string, rows: string[]): Sample => ({
  id, name, note, cells: parseDesign(rows),
});

/** 第1回からの6種。比較の基準なので、形と順番を変えない。先頭の2つがチームA・Bの初期設計。 */
export const SAMPLES: readonly Sample[] = [
  sample('hunter', '狩猟型', '広い口で餌も敵も刈り取る', ['m^ m^ m^', '.. v^ ..', '.. gv ..']),
  sample('fortress', '全方位型', '側面にも口を持ち、近づく敵をかじる', ['.. m^ ..', 'm< v^ m>', '.. gv ..']),
  sample('forager', '採餌型', '小さく安く、数で増える', ['m^', 'v^', 'gv']),
  sample('sweeper', '横広型', '口を並べて餌を総ざらいする', ['m^ m^ m^ m^ m^', '.. gv v^ gv ..']),
  sample('diagonal', '斜行型', '2方向の推進でジグザグに進む', ['m^ m>', 'v^ v>', 'gv ..']),
  sample('sessile', '固着型', '動かず、その場で向きだけ変える', ['m^', 'gv']),
];

/** 第2回の探索で見つかった設計。 */
export const FOUND_SAMPLES: readonly Sample[] = [
  sample('duo', '二口型', '4細胞の軽量型。Ver.2の有力形', ['m^ m^', '.. v^', '.. g>']),
  sample('trio', '三口型', '6細胞で正面と横に口を持つ。Ver.2の有力形', ['m< m^ ..', 'v^ v^ m^', '.. g> ..']),
  sample('guard', '護衛型', '7細胞で横と後ろも守る。Ver.2の有力形', ['v^ m^ m^ m>', 'mv v^ .. ..', '.. g< .. ..']),
  sample('twin', '双発型', '口2つを運動2つで押す', ['m^ m^', 'v^ v^', 'g< ..']),
  sample('heavy', '重装型', '口3つを運動3つで押す大型', ['m^ m^ ..', 'v^ v^ m^', '.. gv v^']),
  sample('maw', '多口型', '口を5つ並べる。Ver.1で最強級', ['m^ m^ m^ m^', 'm< v^ .. ..', '.. gv .. ..']),
];

/** 第3回の探索で、Ver.3 の有力形として見つかった設計。 */
export const V3_SAMPLES: readonly Sample[] = [
  sample('dash', '俊足型', '口1つを運動2つで運ぶ、速さ200%の軽量型', ['m^ ..', 'v^ v^', 'gv ..']),
  sample('sprint', '疾走型', '運動3つ。前と後ろに離れた口を持つ', ['.. m^ .. ..', 'v^ v^ .. ..', '.. gv v^ m^']),
  sample('quad', '四発型', '運動4つを横に並べ、口2つを前に載せる', ['.. m^ m^ ..', 'v^ v^ v^ v^', '.. .. gv ..']),
  sample('comb', 'くし型', '四発型の口を離したもの。幅広く拾う', ['.. m^ .. m^', 'v^ v^ v^ v^', '.. .. gv ..']),
];

/** 実験F（移動コスト）の探索で、有力形として見つかった設計。 */
export const F_SAMPLES: readonly Sample[] = [
  sample('stagger', '段違い型', '運動2つの5細胞。口を前と横にずらして置く', ['m^ .. ..', 'v^ v^ m^', '.. gv ..']),
  sample('abreast', '並走型', '運動3つの上に、口2つを離して載せる', ['m^ .. m^', 'v^ v^ v^', '.. gv ..']),
  sample('scatter', '散らし型', '口3つを、前・横・後ろに散らす', ['.. m^ .. ..', 'm^ v^ .. ..', '.. gv v^ m^']),
];

/** 実験G（消化時間）の探索で、有力形として見つかった設計。 */
export const G_SAMPLES: readonly Sample[] = [
  sample('trident', '三叉型', '運動3つを横に並べ、口3つを離して配る', ['.. m^ .. m^', 'm^ v^ v^ v^', '.. .. gv ..']),
];

/** 採餌と捕食を分けるルール（H・H+I）用。名前は見分けるためだけのもので、特別な能力や補正はない。 */
export const H_SAMPLES: readonly Sample[] = [
  sample('grazer', '草食型', '採餌だけ。H・H+Iの最有力形', ['e^ .. ..', 'v^ v^ e^', '.. gv ..']),
  sample('omnivore', '雑食型', '採餌2つに捕食1つを混ぜる', ['.. e^ .. ..', 'k^ v^ .. ..', '.. gv v^ e^']),
  sample('nibbler', '小型雑食型', '4細胞。採餌と捕食を1つずつ持つ', ['.. e^', 'k^ v^', '.. gv']),
  sample('carnivore', '肉食型', '捕食2つに採餌1つ', ['.. e^ ..', 'k^ v^ k^', '.. gv ..']),
  sample('twofang', '二牙型', '雑食型の採餌を1つ、捕食に替えたもの', ['.. k^ .. ..', 'k^ v^ .. ..', '.. gv v^ e^']),
  sample('brood', '多産肉食型', '捕食2つと生殖2つを、運動1つでゆっくり運ぶ', ['e^ k^ ..', 'v^ gv k^', '.. gv ..']),
];
/** 防御細胞を、従来の口と組み合わせるルール（I）用。 */
export const I_SAMPLES: readonly Sample[] = [
  sample('shieldrear', '後盾型', '三叉型の後ろに防御を1つ足す', ['.. m^ .. m^', 'm^ v^ v^ v^', '.. .. gv d^']),
  sample('shieldsides', '両盾型', '狩猟型の両わきを防御で固める', ['m^ m^ m^', 'd^ v^ d^', '.. gv ..']),
];
/** 採餌・捕食・防御をすべて使うルール（H+I）用。 */
export const HI_SAMPLES: readonly Sample[] = [
  sample('shieldgrazer', '盾草食型', '採餌2つに、前の防御1つ', ['.. d^ .. ..', 'e^ v^ .. ..', '.. gv v^ e^']),
  sample('shieldcarnivore', '盾肉食型', '採餌2つ・捕食2つに、防御1つ', ['.. e^ k^ ..', 'e^ v^ gv k^', '.. d^ .. ..']),
];

/** 画面と計測で使う、サンプルのまとまり。見つかった順に並べる。 */
export const SAMPLE_GROUPS: readonly { label: string; samples: readonly Sample[] }[] = [
  { label: '第1回からの6種', samples: SAMPLES },
  { label: '第2回で見つかった設計', samples: FOUND_SAMPLES },
  { label: 'Ver.3の有力形', samples: V3_SAMPLES },
  { label: '実験Fの有力形', samples: F_SAMPLES },
  { label: '実験G（Ver.4）の有力形', samples: G_SAMPLES },
  { label: '採餌と捕食を分ける（H・H+I用）', samples: H_SAMPLES },
  { label: '防御を加える（I用）', samples: I_SAMPLES },
  { label: '分離＋防御（H+I用）', samples: HI_SAMPLES },
];
