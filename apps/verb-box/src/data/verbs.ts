// The full verb list (大分類 / 小分類 / 動詞). Each verb becomes one entry; a verb that appears
// twice (引き寄せる, 広げる) gets a second entry with id "<verb>-2" so both can have their own toy.
// VARIANTS adds extra toys for one verb in the same place (shown as 伸ばす１, 伸ばす２).
const RAW = `
移動	基本移動	歩く、走る、跳ぶ、登る、泳ぐ、潜る、飛ぶ
移動	特殊移動	滑る、転がる、すり抜ける、漂う、瞬間移動する
移動	位置操作	押す、引く、ずらす、寄せる、離す
移動	上下操作	持ち上げる、下ろす、落とす、浮かせる、沈める
回転	方向操作	回す、傾ける、ひねる、ねじる、裏返す、反転させる
振動	揺れ	揺らす、振る、震わせる、弾ませる、なびかせる
振動	波・曲線	うねる、はためく、くねらせる、しならせる
開閉	開く動作	開く、めくる、広げる、はだける、たくし上げる
開閉	閉じる動作	閉じる、畳む、包む、覆う
接触	触れる	触る、なでる、さする、こする、なぞる、くすぐる
接触	力を加える	押し当てる、突く、挟む、圧迫する
把持	保持	つかむ、握る、つまむ、抱える、引っ掛ける
把持	運搬	拾う、持つ、運ぶ、置く、渡す、放す
変形	形状	曲げる、伸ばす、縮める、折る、歪める
変形	体積	膨らませる、潰す、へこませる、圧縮する
分離	取り外し	剥がす、外す、抜く、ほどく、むしる
分離	切断	切る、ちぎる、裂く、切り離す、分割する
結合	接続	付ける、繋ぐ、重ねる、組み合わせる、差し込む
結合	拘束	巻く、結ぶ、縛る、絡める、固定する
結合	統合	合体する、融合する、吸収する
放出	投射	投げる、飛ばす、撃つ、吐き出す
放出	拡散	撒く、散らす、吹き飛ばす、解放する
収集	回収	集める、採る、捕まえる、釣る、すくう
収集	吸引	吸い込む、引き寄せる、巻き取る、たぐり寄せる
戦闘	攻撃	殴る、蹴る、斬る、刺す、叩く、ぶつける
戦闘	防御	防ぐ、弾く、受け流す、構える
戦闘	回避	避ける、しゃがむ、逃げる、隠れる
破壊	破砕	壊す、砕く、割る、破る、崩す、爆破する
破壊	加工	削る、掘る、削り取る、穴を開ける
制作	構築	作る、組み立てる、積む、建てる
制作	加工	混ぜる、染める、描く、刻む、変換する
液体	流動	注ぐ、垂らす、流す、漏らす、滴る
液体	作用	浸す、濡らす、絞る、乾かす
物理	力	引き寄せる、反発する、吸着する、加速する、減速する
物理	光	反射する、透過する、屈折する、照らす、遮る
状態変化	熱	燃える、凍る、溶ける、蒸発する、固まる
状態変化	性質	硬くなる、柔らかくなる、重くなる、軽くなる
生命	成長	生まれる、育つ、増える、進化する、繁殖する
生命	衰退	枯れる、腐る、老いる、死ぬ
生命	干渉	感染する、寄生する、侵食する、治す、蘇生する
空間	空間操作	広げる、狭める、反転する、繋げる、入れ替える
空間	出現・消失	現れる、消える、湧く、召喚する
時間	時間操作	止める、進める、巻き戻す、繰り返す、遅らせる
特殊能力	変換	変身する、擬態する、模倣する、変質させる
特殊能力	増減	複製する、分裂する、消滅させる、蓄える
探索	発見	探す、調べる、覗く、観測する、発見する
認知	思考	覚える、忘れる、記憶する、推測する、予測する
社会	交流	話す、聞く、教える、交換する、交渉する
社会	干渉	騙す、奪う、従える、操る、指示する、育てる
身体	姿勢	反る、かがむ、のけぞる、うつむく、もたれかかる
`;

export interface Verb {
  id: string;
  verb: string;
  /** What the list and the play screen show: the verb, plus a number when it has variants. */
  label: string;
  major: string;
  minor: string;
}

export interface Group {
  major: string;
  rows: { minor: string; verbs: Verb[] }[];
}

/** Verbs that get more than one toy in the same row (count = how many). */
export const VARIANTS: Record<string, number> = { 伸ばす: 2 };

const WIDE_DIGITS = '０１２３４５６７８９';

export function parseVerbs(raw: string, variants: Record<string, number> = {}): Verb[] {
  const seen = new Map<string, number>();
  const out: Verb[] = [];
  for (const line of raw.split('\n')) {
    const cols = line.split('\t').map((s) => s.trim());
    if (cols.length < 3 || !cols[2]) continue;
    const [major, minor, list] = cols;
    for (const verb of list.split('、').map((s) => s.trim()).filter(Boolean)) {
      const copies = Math.max(1, variants[verb] ?? 1);
      for (let k = 1; k <= copies; k++) {
        const n = (seen.get(verb) ?? 0) + 1;
        seen.set(verb, n);
        const label = copies > 1 ? `${verb}${String(k).replace(/\d/g, (d) => WIDE_DIGITS[Number(d)])}` : verb;
        out.push({ id: n === 1 ? verb : `${verb}-${n}`, verb, label, major, minor });
      }
    }
  }
  return out;
}

export function groupVerbs(verbs: Verb[]): Group[] {
  const groups: Group[] = [];
  for (const v of verbs) {
    let g = groups.find((x) => x.major === v.major);
    if (!g) groups.push((g = { major: v.major, rows: [] }));
    let row = g.rows.find((r) => r.minor === v.minor);
    if (!row) g.rows.push((row = { minor: v.minor, verbs: [] }));
    row.verbs.push(v);
  }
  return groups;
}

export const VERBS: Verb[] = parseVerbs(RAW, VARIANTS);
export const VERB_BY_ID = new Map(VERBS.map((v) => [v.id, v]));
