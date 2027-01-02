/**
 * 新しいサンプル生物の候補を作る。形は左右対称で、暮らし方（稼ぎ方と、根を張るか動くか）ごとに作り分ける。
 * まとめて測るのは npm run survey -- candidates
 */
import { Rng } from '../src/sim/rng.ts';
import type { CellKind } from '../src/life/cells.ts';
import { traitsOf, type DnaCell } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';

export interface Candidate { id: string; niche: string; cells: DnaCell[] }
const walk: CellKind[] = ['motor', 'sense', 'gonad'];
/** 必ず持つ細胞と、足してよい細胞 */
export const NICHES: Record<string, [CellKind[], CellKind[]]> = {
  植物: [['photo', 'gonad'], ['photo', 'photo', 'store', 'shell', 'gonad']],
  腐生植物: [['photo', 'rot', 'gonad'], ['photo', 'rot', 'store', 'shell', 'gonad']],
  食虫植物: [['photo', 'fang', 'gonad'], ['photo', 'fang', 'store', 'shell', 'gonad']],
  菌類: [['rot', 'gonad'], ['rot', 'rot', 'store', 'shell', 'gonad']],
  待ち伏せ: [['fang', 'gonad'], ['fang', 'fang', 'store', 'shell', 'gonad']],
  泳ぐ植物: [['photo', ...walk], ['photo', 'photo', 'motor', 'store', 'shell', 'gonad']],
  光る草食: [['graze', 'photo', ...walk], ['graze', 'photo', 'motor', 'store', 'gonad']],
  草食: [['graze', ...walk], ['graze', 'motor', 'store', 'shell', 'gonad', 'sense']],
  肉食: [['fang', ...walk], ['fang', 'motor', 'store', 'store', 'gonad', 'sense']],
  分解: [['rot', ...walk], ['rot', 'motor', 'store', 'shell', 'gonad', 'sense']],
  掃除屋: [['fang', 'rot', ...walk], ['fang', 'rot', 'motor', 'store', 'gonad']],
  落ち葉食い: [['graze', 'rot', ...walk], ['graze', 'rot', 'motor', 'store', 'gonad']],
};
const AXIS = 6;
type Half = Map<string, CellKind>; // 軸からのずれ dx（0以上）と y
const build = (half: Half): DnaCell[] => [...half].flatMap(([k, kind]) => { const [dx, y] = k.split(',').map(Number); return [...new Set([dx, -dx])].map((d) => ({ x: AXIS + d, y, kind, dir: 0 as const })); });
const fine = (niche: string, half: Half) => {
  const cells = build(half), t = traitsOf(cells, P), kinds = new Set(cells.map((c) => c.kind)), [must, more] = NICHES[niche];
  return cells.length >= 3 && cells.length <= 24 && must.every((k) => kinds.has(k)) && [...kinds].every((k) => must.includes(k) || more.includes(k)) && !t.errors.length && !t.warnings.length;
};
const around = (half: Half) => [...half.keys()].flatMap((k) => { const [x, y] = k.split(',').map(Number); return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]; }).filter(([x, y]) => x >= 0 && x <= 5 && y >= 0 && y < 12 && !half.has(`${x},${y}`)).map(([x, y]) => `${x},${y}`);

export function randomCandidate(niche: string, n: number): Candidate {
  const [must, more] = NICHES[niche], rng = new Rng(77_000 + n * 6151 + Object.keys(NICHES).indexOf(niche) * 104_729);
  for (;;) {
    const parts = Math.max(must.length, 2 + rng.int(9)), kinds = [...must];
    while (kinds.length < parts) kinds.push(more[rng.int(more.length)]);
    rng.shuffle(kinds);
    const half: Half = new Map([['0,6', kinds[0]]]);
    for (const k of kinds.slice(1)) { const spots = around(half); half.set(spots[rng.int(spots.length)], k); }
    if (fine(niche, half)) return { id: `${niche}${n}`, niche, cells: build(half) };
  }
}
/** 左右1組を、変える・足す・外すのどれか1つだけ変えた形 */
export function mutate(c: Candidate, n: number): Candidate {
  const rng = new Rng(990_000 + n * 7919 + c.cells.length * 31 + Number(c.id.replace(/\D/g, '').slice(0, 6))), pool = [...new Set(NICHES[c.niche].flat())];
  for (;;) {
    const half: Half = new Map(c.cells.filter((v) => v.x >= AXIS).map((v) => [`${v.x - AXIS},${v.y}`, v.kind])), keys = [...half.keys()], spots = around(half), way = rng.int(3);
    if (way === 0) half.set(keys[rng.int(keys.length)], pool[rng.int(pool.length)]);
    else if (way === 1) half.set(spots[rng.int(spots.length)], pool[rng.int(pool.length)]);
    else half.delete(keys[rng.int(keys.length)]);
    const cells = build(half);
    if (fine(c.niche, half) && JSON.stringify(cells) !== JSON.stringify(c.cells)) return { id: `${c.id}-${n}`, niche: c.niche, cells };
  }
}
