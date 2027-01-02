import { FANG, GRAZE, MOTOR, PHOTO, ROT, SENSE, SHELL } from '../life/cells.ts';
import { FEATURES } from '../life/features.ts';
import { BEARS, DIRECT, focusOf, LAYS, traitsOf } from '../life/dna.ts';
import type { LifeParams } from '../life/params.ts';
import type { LifeWorld, Species } from '../life/world.ts';

/** ゲーム内の「ルールとコツ」。数字は、いまの世界の設定から作る。くわしい版は docs/rules-life.md */
export type Topic = 'basic' | 'cell' | 'eat' | 'grow' | 'brood' | 'move' | 'tips';
export interface Rule { title: string; text: string }
const ALL: readonly [Topic, string][] = [['basic', '基本'], ['cell', '細胞'], ['eat', '食べる'], ['grow', '増える・死ぬ'], ['brood', '卵と胎生'], ['move', 'いつ動くか'], ['tips', '設計のコツ']];
export const TOPICS = ALL.filter(([id]) => (FEATURES.brood || id !== 'brood') && (FEATURES.moves || id !== 'move'));

const pct = (v: number) => `${Math.round(v * 100)}%`;
export const birthRest = (n: number, gonads: number, p: LifeParams) => Math.max(1, Math.round(p.birthRest * (n / 10) ** 0.7 / gonads));
export const lifespan = (n: number, p: LifeParams) => Math.round(p.lifespan * (n / 10) ** 0.25);

export function rules(topic: Topic, p: LifeParams): Rule[] {
  switch (topic) {
    case 'basic': return [
      { title: '目的', text: '自分のDNAを世界に広げること。目安は「DNA占有率」（世界の全生命のDNA量のうち、自分のDNAの割合）です。決まった終わりや勝敗はありません。' },
      { title: 'DNA量', text: '生きている体に今ある細胞へ、種類ごとの点をかけて足したものです。はじめの設定では、動く・食べる・見る細胞は点が高く、光合成と殻は低くなります。育っていない細胞や失った細胞、死骸は数えません。ためたエネルギーとも別です。細胞の数や個体数の割合とは違います。' },
      { title: 'DNA量は成績だけ', text: '点を変えても、速さ・食べる量・産む数など、生命の動きは変わりません。点は一覧の「数え方」で変えられます。' },
      { title: '放したら見守る', text: '放したあとの個体は操作できません。いつでも、設計を変えた別のDNAを追加で放せます。すでにいる個体の設計は変わりません。' },
      { title: '2つの層', text: '運動細胞が1つもない体は、地面に根を張ります。動く生命は、その上を歩けます。同じ層の生命どうしは重なれません。' },
      { title: '動く生命は歩き続ける', text: '運動細胞のある体は、いつも動こうとします。食べものが見えていないときも、探して歩き続けます。' },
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
    case 'brood': return [
      { title: '産み方は3つ', text: '生殖細胞だけなら、小さな子をすぐに産みます（直接出生）。上下左右のとなりに「卵」を置くと卵生、「胎盤」を置くと胎生になります。1つの設計で使えるのは、どれか1つです。' },
      { title: 'はたらく組', text: '生殖細胞は、外に面している必要があります。卵と胎盤は、体の中でもかまいません。となりに器官がない生殖細胞は休みます。器官を失っても、直接出生には変わりません。' },
      { title: '卵生', text: `産むときに、体・卵黄・卵殻の費用をまとめて払います。払ったあと、ためられる量の${pct(p.broodKeep)}が残るときだけ産みます。卵は1マスを取り、親がいなくなっても育ちます。設計の約半分まで育つと、かえります。` },
      { title: '卵の弱点', text: `卵は動けず、${p.eggHits}回の攻撃で割れます。動く生命の卵は捕食細胞に、根を張る生命の卵は採餌細胞に食べられます。かえる場所がなければ待ち、卵黄がなくなると死にます。` },
      { title: '胎生', text: `胎盤1つで、同時に1体を育てます。成長の費用は少しずつ払い、残りがためられる量の${pct(p.wombKeep)}を切ると止まります。食べれば再開します。子は、すべての細胞がそろった体で生まれます。` },
      { title: '胎生の弱点', text: '親が死ぬと、おなかの子も死にます。胎盤を壊されると、そこにいる子を失います。育てている間の維持費は、支払いが止まっている間もかかります。' },
    ];
    case 'move': return [
      { title: '設計に1つだけ', text: '運動細胞のある設計は、「いつ動くか」を3つから選べます。体全体に1つだけで、子にも引き継がれます。向きや、食べものの選び方は変わりません。' },
      { title: '常時', text: '探し歩き続けます。はじめの設定です。' },
      { title: '空腹時', text: '残りが半分以下になると動き始め、75%までたまると休みます。その間の量では、直前の状態を続けます。' },
      { title: '食料感知時', text: '食べられる相手が見えている間だけ動きます。獲物がよく通る場所に向きます。感覚細胞が育っていない間や、失った間は、ふつうに歩きます。' },
      { title: '止まるのは移動だけ', text: `食べる・産む・育つは続き、維持費もかかります。減るのは移動の費用（1細胞を1マス運ぶのに${p.moveCost}）だけです。止まっている間は、天敵が来ても逃げません。` },
    ];
    case 'tips': return [
      { title: 'まず写して、1か所だけ変える', text: 'サンプルを写し、1〜2細胞だけ変えて放すと、何が効いたか分かりやすくなります。' },
      { title: '餓死しないか確かめる', text: '設計画面のステータスに、必要な食事の量と、食べずに耐えられる長さが出ます。餓死の多くは生まれたばかりの子なので、「生まれた子」の値を先に見ます。生殖細胞の近くに置いた細胞ほど、子が持って生まれやすくなります。「今の世界で試す」なら、放す前に結果の傾向が分かります。' },
      { title: '餓死が多いなら', text: '維持費のかかる細胞を減らすか、食べる細胞を足します。食べものが途切れる場所では、貯蔵が役立ちます。' },
      { title: '食べられるなら', text: '殻を、守りたい細胞のとなりへ。殻が代わりに攻撃を受けます。動く生命なら、感覚細胞と速さで逃げる手もあります。' },
      { title: '目・口・生殖は外側へ', text: '感覚細胞と生殖細胞は、上下左右のどれか1方向が体の外まで開いていれば、はたらきます。囲まれると、見えず、産めません。動く体の捕食細胞も、獲物に触れる外側に置きます。' },
      { title: '速さは割合で決まる', text: `速さは「${p.thrust}×運動細胞÷全細胞」。細胞を足すと、そのぶん遅くなります。反対向きの運動細胞は打ち消し合います。` },
      { title: 'DNA量と生き残りやすさは別', text: '点の高い細胞を増やすと1体のDNA量は上がりますが、費用と維持費も増えます。点の低い殻や貯蔵も、生き残って数を増やすのに役立ちます。設計画面の「成体のDNA量」だけでなく、試した結果の占有率を見てください。' },
      { title: '大きさの損得', text: '大きい体は、1細胞あたりの維持費が安く、長生きで、ずっと軽い相手を押しのけます。小さい体は、安く早く増えます。' },
      { title: '放す場所を選ぶ', text: '植物は明るく空いた場所へ、草食は植物のそばへ、肉食は獲物の群れのそばへ。一度に多く放すと、食べものを取り合います。' },
    ];
  }
}

/** 自作DNAの記録に合わせた助言。記録が少ないうちは何も言わない。 */
export function advice(w: LifeWorld, s: Species): { text: string; topic: Topic } | null {
  const p = w.params, t = traitsOf(s.cells, p), has = (k: number) => s.body.kind.includes(k);
  if (t.warnings.length) return { text: `${t.warnings[0]}。`, topic: 'cell' };
  const { mode } = s.body, b = s.brood;
  if (mode === LAYS && b.laid >= 5 && b.eggEaten * 2 > b.laid) return { text: '産んだ卵の半分以上が食べられています。天敵の少ない場所へ放すか、かえるまでが短い小さな体にするのも手です。', topic: 'brood' };
  if (mode === BEARS && b.conceived >= 5 && (b.lostParent + b.lostOrgan) * 2 > b.conceived) return { text: 'おなかの子の半分以上を、生まれる前に失っています。貯蔵を足すか、体を小さくして妊娠を短くするのも手です。', topic: 'brood' };
  const d = s.deaths, dead = d.eaten + d.starved + d.aged;
  if (dead < 5) return null;
  if (!s.births && s.body.vents && mode === DIRECT) return { text: `子を産むには、エネルギーが${Math.ceil(t.birth + t.capacity * 0.1)}必要です。小さくするか、食べる細胞を増やすと届きやすくなります。`, topic: 'grow' };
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
