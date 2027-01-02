import type { Dir } from '../sim/geometry.ts';
import type { CellKind } from './cells.ts';
import { DNA_SIZE, type Dna, type DnaCell } from './dna.ts';

const LETTERS: Record<string, CellKind> = {
  p: 'photo', g: 'graze', f: 'fang', r: 'rot', s: 'sense', o: 'gonad', b: 'store', h: 'shell', e: 'egg', w: 'womb',
};
const ARROWS: Record<string, Dir> = { '^': 0, '>': 1, v: 2, '<': 3 };

/** 1文字1マスで形を書く。p光合成 g採餌 f捕食 r分解 s感覚 o生殖 b貯蔵 h殻 e卵 w胎盤、^>v< は運動、. は空き。 */
export function draw(...rows: string[]): DnaCell[] {
  const w = Math.max(...rows.map((r) => r.length));
  const left = Math.floor((DNA_SIZE - w) / 2), top = Math.floor((DNA_SIZE - rows.length) / 2);
  return rows.flatMap((row, y) => [...row].flatMap((ch, x): DnaCell[] => ch === '.' ? []
    : [{ x: x + left, y: y + top, kind: LETTERS[ch] ?? 'motor', dir: ARROWS[ch] ?? 0 }]));
}

export interface Sample extends Dna { id: string; note: string }
const sample = (id: string, name: string, color: string, note: string, ...rows: string[]): Sample => ({ id, name, color, note, cells: draw(...rows) });

/** 名前と色は見分けるためのもの。特別な能力や補正はない。 */
export const SAMPLES: readonly Sample[] = [
  sample('moss', 'コケ', '#3f9d5a', '小さく安い植物。すぐ増える', 'p.', 'op'),
  sample('fern', 'シダ', '#7fc24a', '枝を広げた植物。貯蔵を持つ', 'p.p.p', 'ppbpp', '..o..'),
  sample('bramble', 'イバラ', '#2f8f8a', '殻で身を守る、育ちの遅い植物', '.php.', 'hphph', '.pop.'),
  sample('mite', 'コダニ', '#ffe066', '小さな草食。数で増える', 'gs', '^o'),
  sample('hopper', 'ハネムシ', '#ffb02e', '足の速い草食。食べながら渡り歩く', 'gsg', '^o^'),
  sample('tortoise', 'ヨロイガメ', '#c9a27a', '殻をまとった大きな草食', '.gsg.', 'hgbgh', 'h^o^h', 'b^.^b'),
  sample('fox', 'カケギツネ', '#ff6b57', '目のよい、足の速い肉食', 'fsf', '^^^', '.o.'),
  sample('tiger', 'オオトラ', '#ff3d7f', '貯蔵を持つ大型の肉食', 'f.s.f', 'ffbff', '^^b^^', '.^o^.'),
  sample('trap', 'ハエトリ', '#19c3a5', '根を張ったまま、近づく虫を食べる植物', 'f.f', 'pop', 'fpf'),
  sample('beetle', 'シデムシ', '#a98bff', '死骸を探して歩く分解者', 'rsr', '^o^'),
  sample('bear', 'ザッショク', '#e8e4da', '草も肉も死骸も食べる', 'gsf', '^b^', 'ro^'),
  sample('mushroom', 'ツキヨタケ', '#4f7dff', '地面に生え、光と落ち葉の両方で育つ', 'rhr', '.h.', 'pop', 'h.h'),
  sample('antlion', 'アリジゴク', '#b5653a', '根を張ったまま動かず、触れた虫を食べる', 'bf.fb', '.fof.', '.hfh.', '.fof.'),
  sample('scarab', 'センチコガネ', '#d85be8', '足の速い分解者。死骸へ急ぐ', '^o^', '^s^', 'r.r'),
];
/** 繁殖のしかたを比べるための、同じ原型の肉食。違うのは、生殖細胞の左どなりの1マスだけ */
export const BREED_SAMPLES: readonly Sample[] = [
  sample('fox-direct', '直生ギツネ', '#f5a3c7', '直接出生。小さな子が、生まれてすぐ自分で食べる', 'fsf', '^^^', '.o.'),
  sample('fox-egg', '卵生ギツネ', '#59d8e6', '卵生。産むときにまとめて払い、少し育った子がかえる', 'fsf', '^^^', 'eo.'),
  sample('fox-womb', '胎生ギツネ', '#8f5be8', '胎生。妊娠中に少しずつ払い、大人の体で産む', 'fsf', '^^^', 'wo.'),
];
export const findSample = (id: string): Sample => [...SAMPLES, ...BREED_SAMPLES].find((s) => s.id === id)!;
