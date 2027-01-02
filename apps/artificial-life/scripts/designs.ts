/** 計測用に、設計を作る・1か所変える・文字で表す。explore と ecology で使う。 */
import { usableSpecs } from '../src/sim/cells.ts';
import { checkDesign, DEFAULT_DIR, hasFacing, type Design, type DesignCell } from '../src/sim/design.ts';
import { DIR_VEC, type Dir } from '../src/sim/geometry.ts';
import type { Params } from '../src/sim/params.ts';
import type { Rng } from '../src/sim/rng.ts';
import { LETTER } from '../src/sim/samples.ts';

export function rowsOf(cells: Design): string[] {
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const rows: string[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    const row: string[] = [];
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      const c = cells.find((v) => v.x === x && v.y === y);
      row.push(c ? `${LETTER[c.type]}${'^>v<'[c.dir]}` : '..');
    }
    rows.push(row.join(' '));
  }
  return rows;
}

/** ルールで使える細胞だけから、設計を作ったり変えたりする道具。limit は細胞の数の上限。 */
export function designer(params: Params, rng: Rng, limit = 14) {
  const types = usableSpecs(params).map((s) => s.type);
  const plain = (cells: Design): DesignCell[] =>
    cells.map((c) => (hasFacing(c.type, params) ? { ...c } : { ...c, dir: DEFAULT_DIR[c.type] }));
  /** 置き場所と左右の違いを除いて、同じ設計かを比べる文字列 */
  const keyOf = (cells: Design): string => {
    const mirror = cells.map((c) => ({ ...c, x: 7 - c.x, dir: (c.dir % 2 ? 4 - c.dir : c.dir) as Dir }));
    return [cells, mirror].map((v) => rowsOf(plain(v)).join('/')).sort()[0];
  };
  /** 食べる手段と産む手段があり、投入できるもの。捕食細胞だけの設計や、動かない設計も残す。 */
  const valid = (cells: Design) => {
    const { errors, warnings } = checkDesign(cells, params);
    return !errors.length && !warnings.some((t) => /食べられません$|増えません|子を出せません|囲まれて/.test(t));
  };
  const free = (cells: Design, x: number, y: number) =>
    x >= 0 && y >= 0 && x < 8 && y < 8 && !cells.some((v) => v.x === x && v.y === y);
  const cell = (x: number, y: number): DesignCell => ({ x, y, type: types[rng.int(types.length)], dir: rng.int(4) as Dir });

  const random = (): DesignCell[] => {
    for (;;) {
      const size = 4 + rng.int(7);
      const cells = [cell(4, 4)];
      while (cells.length < size) {
        const base = cells[rng.int(cells.length)];
        const d = DIR_VEC[rng.int(4)];
        if (free(cells, base.x + d.x, base.y + d.y)) cells.push(cell(base.x + d.x, base.y + d.y));
      }
      if (valid(cells)) return plain(cells);
    }
  };
  /** 足す・消す・種類を変える・向きを変える・別の場所へ動かす、のどれか。3回に1回は続けて2か所変える。 */
  const mutate = (design: Design): DesignCell[] => {
    for (;;) {
      let cells = plain(design);
      for (let n = rng.int(3) ? 1 : 2; n > 0; n--) {
        const i = rng.int(cells.length);
        const kind = rng.int(5);
        if (kind === 1 || kind === 4) cells = cells.filter((_, j) => j !== i);
        if (kind === 2) cells[i].type = types[rng.int(types.length)];
        if (kind === 3) cells[i].dir = rng.int(4) as Dir;
        if ((kind === 0 || kind === 4) && cells.length) {
          const base = cells[rng.int(cells.length)];
          const d = DIR_VEC[rng.int(4)];
          if (free(cells, base.x + d.x, base.y + d.y)) cells.push(cell(base.x + d.x, base.y + d.y));
        }
        if (!cells.length) break;
      }
      if (cells.length && cells.length <= limit && valid(cells) && keyOf(cells) !== keyOf(design)) return plain(cells);
    }
  };
  return { plain, keyOf, valid, random, mutate };
}

/** 勝率の表から、互いに読み合ったときの使用率を求める（仮想プレイ）。1つに寄れば一強、分かれれば相性がある。 */
export function mixOf(rate: readonly (readonly number[])[], rounds = 4000): number[] {
  const n = rate.length;
  const played = new Array<number>(n).fill(0);
  const total = new Array<number>(n).fill(0);
  let pick = 0;
  for (let r = 0; r < rounds; r++) {
    played[pick]++;
    for (let i = 0; i < n; i++) total[i] += rate[i][pick] - 0.5;
    pick = total.indexOf(Math.max(...total));
  }
  return played.map((v) => v / rounds);
}
