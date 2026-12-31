import { FANG, GRAZE, MOTOR, PHOTO, ROT, SENSE, SHELL } from '../life/cells.ts';
import { focusOf, traitsOf } from '../life/dna.ts';
import type { LifeParams } from '../life/params.ts';
import type { LifeWorld, Species } from '../life/world.ts';

/** ゲーム内の「ルールとコツ」。数字は、いまの世界の設定から作る。くわしい版は docs/rules-life.md */
export type Topic = 'basic' | 'cell' | 'eat' | 'grow' | 'tips';
export interface Rule { title: string; text: string }
export const TOPICS: readonly [Topic, string][] = [['basic', '基本'], ['cell', '細胞'], ['eat', '食べる'], ['grow', '増える・死ぬ'], ['tips', '設計のコツ']];

const pct = (v: number) => `${Math.round(v * 100)}%`;
export const birthRest = (n: number, gonads: number, p: LifeParams) => Math.max(1, Math.round(p.birthRest * (n / 10) ** 0.7 / gonads));
export const lifespan = (n: number, p: LifeParams) => Math.round(p.lifespan * (n / 10) ** 0.25);

export function rules(topic: Topic, p: LifeParams): Rule[] {
  switch (topic) {
    case 'basic': return [
      { title: '目的', text: '自分のDNAを世界に広げること。目安は「DNA占有率」（世界の全細胞のうち、自分のDNAの細胞の割合）です。決まった終わりや勝敗はありません。' },
      { title: '放したら見守る', text: '放したあとの個体は操作できません。いつでも、設計を変えた別のDNAを追加で放せます。すでにいる個体の設計は変わりません。' },
      { title: '2つの層', text: '運動細胞が1つもない体は、地面に根を張ります。動く生命は、その上を歩けます。同じ層の生命どうしは重なれません。' },
      { title: '全員に同じ法則', text: '名前や色で有利・不利は付きません。「草食」「肉食」は、細胞の組み合わせから付けた呼び名です。' },
    ];
    case 'cell': return [];
    case 'eat': return [
      { title: '光', text: '光合成細胞が光をエネルギーに変えます。暗い場所、となりに光合成細胞が多い場所、まわりに植物が多い場所では減ります。' },
      { title: '採餌と捕食', text: '採餌細胞は根を張った生命を、捕食細胞は動く生命を、となりか同じマスからかじります。同じDNAどうしは食べ合いません。' },
      { title: '奪える量', text: `細胞を1つ壊すと、その栄養と、相手がためたエネルギーの1細胞分が出ます。手に入るのは採餌で${pct(p.plantYield)}、捕食で${pct(p.meatYield)}です。` },
      { title: '食後の休み', text: `かじった細胞は、採餌で${p.grazeRest}ステップ、捕食で${p.fangRest}ステップ休みます。休みは細胞ごとなので、口が多いほど続けて食べられます。食べた瞬間は足が止まります。` },
      { title: '死骸', text: '分解細胞は、動物の死骸も枯れた植物も食べます。捕食細胞が食べられるのは動物の死骸だけです。' },
      { title: '兼業は効率が落ちる', text: `光合成・採餌・捕食・分解のうち2種類を持つと、それぞれの効率が${pct(focusOf(2, p))}に、3種類なら${pct(focusOf(3, p))}になります。` },
    ];
    case 'grow': return [
      { title: '子を産む条件', text: '生殖細胞が体の外に面していること。体がすべてそろい、産む費用に加えて、ためられる量の1割が残るだけのエネルギーがあること。近くに空きも必要です。' },
      { title: '産む間隔', text: `小さい体ほど短く、外に面した生殖細胞の数で割ります。1つなら、5細胞で約${birthRest(5, 1, p)}、10細胞で約${birthRest(10, 1, p)}、20細胞で約${birthRest(20, 1, p)}ステップ。同じDNAが密集すると、さらに長くなります。` },
      { title: '育つ・治る', text: '子は小さく生まれ、エネルギーを使って設計どおりに育ちます。かじられた傷も、同じしくみで治ります。' },
      { title: '死ぬとき', text: `エネルギーが尽きる（餓死）、かじられてエネルギーを得る細胞をすべて失う、寿命が来る、の3つです。寿命は10細胞で平均${lifespan(10, p)}ステップ、大きい体ほど長くなります。` },
      { title: '体がちぎれたら', text: 'つながりが切れると、いちばん大きいまとまりだけが生き残ります。' },
    ];
    case 'tips': return [
      { title: 'まず写して、1か所だけ変える', text: 'サンプルを写し、1〜2細胞だけ変えて放すと、何が効いたか分かりやすくなります。' },
      { title: '餓死しないか確かめる', text: '設計画面の「食べていけるか」に、必要な食事の量と、食べずに耐えられる長さが出ます。餓死の多くは生まれたばかりの子なので、「生まれた子」の値を先に見ます。生殖細胞の近くに置いた細胞ほど、子が持って生まれやすくなります。「今の世界で試す」なら、放す前に結果の傾向が分かります。' },
      { title: '餓死が多いなら', text: '維持費のかかる細胞を減らすか、食べる細胞を足します。食べものが途切れる場所では、貯蔵が役立ちます。' },
      { title: '食べられるなら', text: '殻を、守りたい細胞のとなりへ。殻が代わりに攻撃を受けます。動く生命なら、感覚細胞と速さで逃げる手もあります。' },
      { title: '目・口・生殖は外側へ', text: '感覚細胞と生殖細胞は、上下左右のどれか1方向が体の外まで開いていれば、はたらきます。囲まれると、見えず、産めません。動く体の捕食細胞も、獲物に触れる外側に置きます。' },
      { title: '速さは割合で決まる', text: `速さは「${p.thrust}×運動細胞÷全細胞」。細胞を足すと、そのぶん遅くなります。反対向きの運動細胞は打ち消し合います。` },
      { title: '大きさの損得', text: '大きい体は、1細胞あたりの維持費が安く、長生きで、ずっと軽い相手を押しのけます。小さい体は、安く早く増えます。' },
      { title: '放す場所を選ぶ', text: '植物は明るく空いた場所へ、草食は植物のそばへ、肉食は獲物の群れのそばへ。一度に多く放すと、食べものを取り合います。' },
    ];
  }
}

/** 自作DNAの記録に合わせた助言。記録が少ないうちは何も言わない。 */
export function advice(w: LifeWorld, s: Species): { text: string; topic: Topic } | null {
  const p = w.params, t = traitsOf(s.cells, p), has = (k: number) => s.body.kind.includes(k);
  if (t.warnings.length) return { text: `${t.warnings[0]}。`, topic: 'cell' };
  const d = s.deaths, dead = d.eaten + d.starved + d.aged;
  if (dead < 5) return null;
  if (!s.births && s.body.vents) return { text: `子を産むには、エネルギーが${Math.ceil(t.birth + t.capacity * 0.1)}必要です。小さくするか、食べる細胞を増やすと届きやすくなります。`, topic: 'grow' };
  if (d.starved >= d.eaten && d.starved >= d.aged) {
    const ways = [PHOTO, GRAZE, FANG, ROT].filter(has).length;
    if (ways > 1) return { text: `餓死が最多です。稼ぎ方を${ways}種類持つため、それぞれの効率が${pct(focusOf(ways, p))}に落ちています。1つにしぼるのも手です。`, topic: 'eat' };
    return { text: has(MOTOR) ? '餓死が最多です。食べる細胞を足すか、貯蔵で食べられない時間に備えるのも手です。放す場所を変えるだけでも結果は変わります。' : '餓死が最多です。明るく空いた場所へ放すか、光合成以外の細胞を減らすのも手です。', topic: 'tips' };
  }
  if (d.eaten >= d.aged) {
    if (!has(SHELL)) return { text: '食べられた死が最多です。守りたい細胞のとなりに殻を置くと、攻撃を引き受けます。', topic: 'tips' };
    if (has(MOTOR) && !has(SENSE)) return { text: '食べられた死が最多です。感覚細胞があれば、天敵から逃げられます。', topic: 'cell' };
    return { text: '食べられた死が最多です。早く産む小さな体にして、減る分を数で補うのも手です。', topic: 'grow' };
  }
  return { text: '寿命まで生きた個体が最多です。生殖細胞を足すと、産む間隔が短くなります。', topic: 'grow' };
}
