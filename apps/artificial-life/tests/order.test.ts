import { describe, expect, it } from 'vitest';
import { compile, type DnaCell } from '../src/life/dna.ts';
import { forecast, larderOf, tryOut } from '../src/life/forecast.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { createWorld, place, stepWorld, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from '../scripts/fingerprint.ts';
import { DESIGNS, ORDERS, play, predict } from '../scripts/order-check.ts';

const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const L1 = DESIGNS['L1（生殖2）'];
/** 獲物と、調べる設計がいる小さな世界 */
function field(cells: DnaCell[], steps = 300): LifeWorld {
  const w = createWorld({ ...LIFE_DEFAULTS, width: 100, height: 70 }, 9);
  place(w, findSample('moss'), 50, 35, 90, 40);
  run(w, 150);
  place(w, findSample('mite'), 50, 35, 30, 35);
  place(w, { name: '自作', color: '#123456', cells, mine: true }, 50, 35, 10, 25);
  return run(w, steps);
}

describe('細胞を置く順番（第15回）', () => {
  it('完成形が同じなら、育つ順・子の形・大きさ・D2・出産費用・速さ・維持費が同じ', () => {
    for (const cells of Object.values(DESIGNS)) for (const f of Object.values(ORDERS)) expect(predict(f(cells))).toEqual(predict(cells));
    expect(predict(L1)).toMatchObject({ seed: 14, n: 17 });
  });
  it('起点は、いちばん前、同じ段なら左の生殖細胞。位置を変えれば子も変わる', () => {
    const from = (...rows: string[]) => { const c = draw(...rows), b = compile([...c].reverse()); const v = [...c].reverse()[b.order[0]]; return [v.x - Math.min(...c.map((k) => k.x)), v.y - Math.min(...c.map((k) => k.y))]; };
    expect(from('.f.', 'o^o', '.o.')).toEqual([0, 1]);
    expect(from('.fo', 'o^.')).toEqual([2, 0]);
    expect(compile(draw('ffsff', 'bb^bh', '^^^^^', '...oo')).seed).not.toBe(14); // 右にしかなければ、子は別の形になる
  });
  it('盤のどこに描いても同じ', () => {
    for (const cells of Object.values(DESIGNS)) {
      const a = predict(cells), b = predict(cells.map((c) => ({ ...c, x: c.x - 2, y: c.y + 2 })));
      expect([b.seed, b.d2, b.cost, b.speed, b.upkeep]).toEqual([a.seed, a.d2, a.cost, a.speed, a.upkeep]);
    }
  });
  it('登録順だけが違う世界は、出生・体・エネルギー・移動・捕食・死亡の推移がすべて一致する', () => {
    for (const cells of Object.values(DESIGNS)) {
      const a = play(cells, 700);
      expect(a.births.length).toBeGreaterThan(0);
      expect(new Set(a.births.map((b) => b.join())).size).toBe(1);
      for (const how of ['右の生殖が先', '逆順', '並べ替え3']) expect(play(ORDERS[how](cells), 700)).toEqual(a);
    }
  }, 60_000);
  it('保存・再開しても一致する。画面の見通しと「今の世界で試す」も同じ', () => {
    const a = field(L1), b = field(ORDERS.逆順(L1));
    expect(fingerprint(b)).toBe(fingerprint(a));
    const a2 = openSnapshot(takeSnapshot(a))!, b2 = openSnapshot(takeSnapshot(b))!;
    for (const w of [a, a2, b2]) run(w, 300);
    expect([fingerprint(a2), fingerprint(b2)]).toEqual([fingerprint(a), fingerprint(a)]);
    const plan = (c: DnaCell[]) => { const f = forecast(c, LIFE_DEFAULTS, larderOf(a)); return { ...f, child: { ...f.child, cells: f.child!.cells.map((i) => `${c[i].x},${c[i].y}`) } }; };
    expect(plan(ORDERS.逆順(L1))).toEqual(plan(L1));
    const snap = takeSnapshot(a), go = (c: DnaCell[]) => tryOut(snap, { name: '別の自作', color: '#ffffff', cells: c }, 1, undefined, 200);
    expect(go(ORDERS.逆順(L1))).toEqual(go(L1));
  }, 30_000);
  it('名前の違う同じ形は、別の系統のまま', () => {
    const w = field(L1, 1), n = w.species.length;
    place(w, { name: '自作2', color: '#654321', cells: ORDERS.逆順(L1), mine: true }, 50, 35, 1, 30);
    place(w, { name: '自作', color: '#123456', cells: ORDERS.逆順(L1), mine: true }, 50, 35, 1, 30);
    expect(w.species.length).toBe(n + 1);
  });
  it('前の版で保存した、置いた順に並んだ世界も、今の体・傷・エネルギーのまま開き、順番に左右されずに続く', () => {
    const w = field(L1, 400), me = w.species.findIndex((s) => s.name === '自作'), raw = takeSnapshot(w) as { rest: LifeWorld; species: LifeWorld['species'] };
    // 前の版の保存を再現：細胞の並びと、個体・盤面の番号を、置いた順（逆順）に付けかえる
    const n = raw.species[me].cells.length, body = w.species[me].body;
    raw.species[me].cells.reverse();
    for (const o of raw.rest.list) if (o.dna === me) {
      for (let i = 0; i < n; i++) if (o.hp[i]) raw.rest.surfaceCell[(o.y + body.ry[o.dir][i]) * w.width + o.x + body.rx[o.dir][i]] = n - 1 - i;
      o.hp.reverse(); o.ready.reverse();
    }
    expect(w.list.some((o) => o.dna === me && o.count < n)).toBe(true); // 育ちかけか、傷ついた個体を含む
    const before = JSON.stringify(raw.rest.list.map((o) => [...o.hp])), v = openSnapshot(raw)!;
    expect(JSON.stringify(raw.rest.list.map((o) => [...o.hp]))).toBe(before); // 元のデータは書き換えない
    expect(v.species[me].cells).toEqual(w.species[me].cells);
    expect(fingerprint(v)).toBe(fingerprint(w));
    expect(fingerprint(run(v, 400))).toBe(fingerprint(run(w, 400)));
  }, 30_000);
});
