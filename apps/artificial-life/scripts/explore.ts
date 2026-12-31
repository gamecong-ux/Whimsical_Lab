/**
 * 未知の設計を試し、強豪に勝てる形がどれだけ多様かを見る（ゲーム内の進化ではなく、計測用の探索）。
 *   npm run explore -- --rule v3 --designs 400 --batch 1
 *     無作為：第1回と同じ条件。各2試合の予選を通った設計を、別の12シードで測り直す
 *   npm run explore -- --rule v3 --improve 12 --batch 1 --save 結果.json
 *     改良：サンプル6種と無作為の2種から始め、1か所ずつ変えて強豪3種への勝率を上げる
 *     --rivals 相手.json 狩猟型などの代わりに戦う相手／--start 出発点.json 改良を始める設計（形式は options.ts）
 * --batch を変えると別の設計群になる。ルールを変えても、同じ --batch なら同じ設計から始まる。
 * 向きを使わないルールでは、捕食・生殖の向きだけが違う設計を同じものとして1つにまとめる。
 */
import { writeFileSync } from 'node:fs';
import { usableSpecs, type CellType } from '../src/sim/cells.ts';
import { checkDesign, convertEaters, countType, DEFAULT_DIR, hasFacing, type Design, type DesignCell } from '../src/sim/design.ts';
import { DIR_VEC, type Dir } from '../src/sim/geometry.ts';
import { Rng } from '../src/sim/rng.ts';
import { SAMPLES } from '../src/sim/samples.ts';
import { rowsOf } from './designs.ts';
import { designsFrom, number, rulesFromArgs, text, type Named } from './options.ts';
import { closePool, playAll, scoreA, type Job } from './pool.ts';

const params = rulesFromArgs();
const rng = new Rng(number('--batch', 1) * 7919);
/** 口を分けるルールでは、第1回のサンプルの口を採餌と捕食に交互に置きかえて使う */
const fit = (cells: Design) => (params.splitMouth ? convertEaters(cells, 'mix') : cells);
const sample = (id: string) => { const s = SAMPLES.find((v) => v.id === id)!; return { name: s.name, cells: [...fit(s.cells)] }; };
/** 比べやすさのため、従来の3種類だけのルールでは第1回と同じ並び（同じ設計群）にする。 */
const TYPES: CellType[] = params.splitMouth || params.guardHits ? usableSpecs(params).map((s) => s.type) : ['mouth', 'motor', 'gonad'];

/** 向きに意味のない細胞の向きを、決まった値にそろえる。 */
const plain = (cells: DesignCell[]): DesignCell[] =>
  cells.map((c) => (hasFacing(c.type, params) ? c : { ...c, dir: DEFAULT_DIR[c.type] }));
/** 置き場所の違いを除いた、設計の同じさを比べるための文字列。 */
const shapeKey = (cells: Design) => rowsOf(plain([...cells])).join('/');

function randomDesign(): DesignCell[] {
  for (;;) {
    const size = 3 + rng.int(8);
    const cells: DesignCell[] = [];
    while (cells.length < size) {
      const base = cells.length ? cells[rng.int(cells.length)] : { x: 4, y: 4 };
      const d = cells.length ? DIR_VEC[rng.int(4)] : { x: 0, y: 0 };
      const x = base.x + d.x;
      const y = base.y + d.y;
      if (x < 0 || y < 0 || x > 7 || y > 7 || cells.some((c) => c.x === x && c.y === y)) continue;
      cells.push({ x, y, type: TYPES[rng.int(TYPES.length)], dir: rng.int(4) as Dir });
    }
    if (!checkDesign(cells, params).warnings.length) return plain(cells);
  }
}

/** 1か所だけ変える：足す・消す・種類を変える・向きを変える */
function mutate(design: Design): DesignCell[] {
  for (;;) {
    const cells = design.map((c) => ({ ...c }));
    const c = cells[rng.int(cells.length)];
    const kind = rng.int(4);
    if (kind === 0) {
      const d = DIR_VEC[rng.int(4)];
      const at = { x: c.x + d.x, y: c.y + d.y };
      if (at.x < 0 || at.y < 0 || at.x > 7 || at.y > 7 || cells.some((v) => v.x === at.x && v.y === at.y)) continue;
      cells.push({ ...at, type: TYPES[rng.int(TYPES.length)], dir: rng.int(4) as Dir });
    } else if (kind === 1) cells.splice(cells.indexOf(c), 1);
    else if (kind === 2) c.type = TYPES[rng.int(TYPES.length)];
    else c.dir = rng.int(4) as Dir;
    const report = checkDesign(cells, params);
    if (report.errors.length || report.warnings.length || shapeKey(cells) === shapeKey(design)) continue;
    return plain(cells);
  }
}

/** 各設計の、相手ごとの勝率。シードは1つおきに側を入れ替える。 */
async function rates(designs: Design[], rivals: Design[], from: number, seeds: number, rules = params): Promise<number[][]> {
  const jobs: Job[] = designs.flatMap((d) => rivals.flatMap((r) => Array.from({ length: seeds }, (_, s): Job => ({
    designs: s % 2 ? [r, d] : [d, r], params: rules, seed: from + s, quick: true,
  }))));
  const results = await playAll(jobs);
  let i = 0;
  return designs.map(() => rivals.map(() => {
    let sum = 0;
    for (let s = 0; s < seeds; s++) sum += s % 2 ? 1 - scoreA(results[i++]) : scoreA(results[i++]);
    return sum / seeds;
  }));
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const show = (cells: Design, names: string[], r: number[]) => {
  console.log(`\n${names.map((v, i) => `対${v} ${pct(r[i])}`).join('／')}／${cells.length}細胞` +
    `（${usableSpecs(params).map((s) => `${s.label}${countType(cells, s.type)}`).join('・')}）`);
  console.log(rowsOf(cells).map((row) => `    ${row}`).join('\n'));
};

const generations = number('--improve', 0);
if (!generations) {
  const rivals = [sample('hunter'), sample('fortress')];
  const names = rivals.map((r) => r.name);
  const unique = new Map<string, DesignCell[]>();
  while (unique.size < number('--designs', 120)) {
    const cells = randomDesign();
    unique.set(shapeKey(cells), cells);
  }
  const designs = [...unique.values()];
  const first = await rates(designs, rivals.map((r) => r.cells), 1, 2);
  const promising = designs.filter((_, i) => first[i][0] + first[i][1] >= 1);
  const again = await rates(promising, rivals.map((r) => r.cells), 100, 12);
  const good = again.filter((r) => r[0] + r[1] >= 0.8).length;
  console.log(`設計 ${designs.length}／予選で1勝以上 ${first.filter((r) => r.some((v) => v > 0)).length}` +
    `（狩猟型に勝ち ${first.filter((r) => r[0] > 0).length}）／再試合 ${promising.length}／再試合の合計0.8以上 ${good}` +
    `／狩猟型に勝ち越し ${again.filter((r) => r[0] > 0.5).length}`);
  promising.map((cells, i) => ({ cells, r: again[i] })).filter(({ r }) => r[0] + r[1] >= 0.8)
    .sort((a, b) => mean(b.r) - mean(a.r)).slice(0, 8).forEach(({ cells, r }) => show(cells, names, r));
} else {
  const given = designsFrom('--rivals');
  const start = designsFrom('--start');
  const rivals: Named[] = given.length ? given : [sample('hunter'), sample('fortress'), sample('forager')];
  const names = rivals.map((r) => r.name);
  const cells = rivals.map((r) => r.cells);
  let line = start.length ? start.map((s) => ({ from: s.name, best: s.cells as Design })) : [
    ...SAMPLES.map((s) => ({ from: s.name, best: fit(s.cells) })),
    ...Array.from({ length: 2 }, (_, i) => ({ from: `無作為${i + 1}`, best: randomDesign() as Design })),
  ];
  const width = 8;
  // 探している間は試合を短くして時間を節約する。最後の測定は本来の長さで行う
  const short = { ...params, maxSteps: Math.min(params.maxSteps, 1000) };
  for (let g = 0; g < generations; g++) {
    // 今の設計も毎回同じ新しいシードで測り直し、まぐれで残り続けるのを防ぐ
    const pool = line.map((l) => {
      const variants = new Map([[shapeKey(l.best), l.best]]);
      for (let i = 0; variants.size <= width && i < 200; i++) {
        const next = mutate(l.best);
        variants.set(shapeKey(next), next);
      }
      return [...variants.values()];
    });
    const starts = pool.map((_, i) => pool.slice(0, i).reduce((n, p) => n + p.length, 0));
    const r = await rates(pool.flat(), cells, 10_000 + g * 100, 4, short);
    line = line.map((l, i) => {
      const scores = pool[i].map((_, j) => mean(r[starts[i] + j]));
      return { ...l, best: pool[i][scores.indexOf(Math.max(...scores))] };
    });
  }
  const final = await rates(line.map((l) => l.best), cells, 50_000, 20);
  line.forEach((l, i) => {
    console.log(`\n■ 出発点：${l.from}`);
    show(l.best, names, final[i]);
  });
  const save = text('--save');
  if (save) writeFileSync(save, JSON.stringify(line.map((l) => ({ name: `改${l.from}`, rows: rowsOf(l.best) })), null, 1));
}
await closePool();
